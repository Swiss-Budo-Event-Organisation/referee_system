from django.contrib.auth.models import User
from django.db import transaction
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers
from rest_framework.validators import UniqueTogetherValidator

from competition import attendance
from competition import grades
from competition.invitations import ROLE_ORDER
from competition.invitations import current_invitation
from competition.invitations import default_subject
from competition.invitations import draft
from competition.invitations import grouped_referees
from competition.invitations import invitable_statuses
from competition.invitations import latest_sent
from competition.invitations import locked_referees
from competition.models import Accommodation
from competition.models import Application
from competition.models import Competition
from competition.models import CompetitionCategory
from competition.models import Event
from competition.models import Grade
from competition.models import InvitedReferee
from competition.permissions import can_invite
from helper.models import Address
from helper.models import Location
from helper.serializers import AddressSerializer
from helper.serializers import LocationSerializer
from helper.serializers import public_address
from referee.models import Referee
from referee.models import RefereeLicense
from referee.permissions import examinable_licenses


class AccommodationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Accommodation
        fields = ["id", "event", "name", "start", "end", "address", "info", "type"]
        validators = [
            UniqueTogetherValidator(
                Accommodation.objects.all(),
                fields=["name", "event"],
                message=_("The accommodation name must be unique for each event."),
            )
        ]

    def validate_address(self, address):
        return public_address(address)


class ApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Application
        fields = [
            "id",
            "user",
            "created",
            "modified",
            "accommodation",
            "accommodation_arrival",
            "accommodation_departure",
            "accommodation_remark",
            "competition",
            "status",
        ]
        read_only_fields = ["created", "modified"]
        validators = [
            UniqueTogetherValidator(
                queryset=Application.objects.all(),
                fields=["user", "competition"],
                message=_(
                    "There must not be more than one application for an event per "
                    "referee."
                ),
            )
        ]


class OwnApplicationSerializer(ApplicationSerializer):
    """
    Application as seen by the applying referee: the status is set by the
    competition admins only. `has_invitation` tells whether the referee
    may read the invitation sent last. `competition_overview` describes the
    competition, so that the referee's list can be filtered without loading
    each competition on its own.
    """

    has_invitation = serializers.SerializerMethodField()
    can_cancel = serializers.BooleanField(source="can_be_cancelled", read_only=True)
    competition_overview = serializers.SerializerMethodField()

    class Meta(ApplicationSerializer.Meta):
        fields = [
            *ApplicationSerializer.Meta.fields,
            "has_invitation",
            "can_cancel",
            "competition_overview",
        ]
        read_only_fields = [
            *ApplicationSerializer.Meta.read_only_fields,
            "status",
        ]

    def get_has_invitation(self, application) -> bool:
        return current_invitation(application) is not None

    def get_competition_overview(self, application) -> dict:
        return CompetitionOverviewSerializer(application.competition).data


class EventApplicationSerializer(ApplicationSerializer):
    """
    Application as listed and added by the admins of an event. Admins may add
    an application for any referee, without the checks referees face when
    applying themselves. Only one application per referee and competition
    is possible, though.
    """

    name = serializers.CharField(source="user.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)

    class Meta(ApplicationSerializer.Meta):
        fields = [
            "id",
            "user",
            "name",
            "competition",
            "status",
            "status_display",
            "created",
        ]
        read_only_fields = ["created", "status"]

    def validate_competition(self, competition):
        event = self.context["event"]
        if competition.event_id != event.pk:
            raise serializers.ValidationError(
                _("This competition does not belong to the event.")
            )
        return competition


class EventApplicationStatusSerializer(serializers.ModelSerializer):
    """
    The status change admins of an event may make to an application: they
    may only set it to cancelled or declined.
    """

    REMOVED = [Application.Status.CANCELLED, Application.Status.DECLINED]

    status = serializers.ChoiceField(
        choices=[(s.value, s.label) for s in REMOVED],
    )

    class Meta:
        model = Application
        fields = ["status"]

    def to_representation(self, instance):
        return EventApplicationSerializer(instance, context=self.context).data


class CompetitionSerializer(serializers.ModelSerializer):
    can_invite = serializers.SerializerMethodField()
    can_confirm_attendance = serializers.SerializerMethodField()
    own_application = serializers.SerializerMethodField()

    class Meta:
        model = Competition
        fields = [
            "id",
            "event",
            "invitor",
            "minimum_level",
            "desired_level",
            "start",
            "duration",
            "competition_fields",
            "category",
            "info",
            "referees",
            "observers",
            "application",
            "application_open",
            "application_close",
            "created",
            "modified",
            "can_invite",
            "can_confirm_attendance",
            "own_application",
        ]
        read_only_fields = ["created", "modified"]

    def get_can_invite(self, competition) -> bool:
        """Whether the requesting user may prepare the invitation."""
        request = self.context.get("request")
        return request is not None and can_invite(request.user, competition)

    def get_can_confirm_attendance(self, competition) -> bool:
        """
        Whether the requesting user may confirm the attendance and enter
        grades (the head referee and staff members, once it has started).
        """
        request = self.context.get("request")
        return request is not None and grades.can_confirm_attendance(
            request.user, competition
        )

    def get_own_application(self, competition) -> dict | None:
        """The requesting user's application for the competition, if any."""
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return None
        application = competition.applications.filter(user__user=request.user).first()
        if application is None:
            return None
        return {
            "id": application.pk,
            "status": application.status,
            "can_cancel": application.can_be_cancelled(),
        }


class OpenAttendanceSerializer(serializers.ModelSerializer):
    """
    A competition with open attendance data, annotated as in
    competition.past_events.with_attendance_state.
    """

    open_attendance = serializers.IntegerField(read_only=True)
    head_referee = serializers.SerializerMethodField()

    class Meta:
        model = Competition
        fields = ["id", "start", "info", "open_attendance", "head_referee"]

    def get_head_referee(self, competition) -> str | None:
        if competition.head_referee_user is None:
            return None
        name = " ".join(
            filter(
                None,
                [
                    competition.head_referee_first_name,
                    competition.head_referee_last_name,
                ],
            )
        )
        return name or competition.head_referee_username


class PastEventSerializer(serializers.ModelSerializer):
    """
    A past event for the list of past events, with its competitions with
    open attendance data that the user may confirm (see
    competition.past_events).
    """

    location = LocationSerializer(read_only=True)
    open_competitions = OpenAttendanceSerializer(many=True, read_only=True)
    # Whether the attendance of every started competition is recorded,
    # whoever their head referee is.
    attendance_complete = serializers.BooleanField(read_only=True)

    class Meta:
        model = Event
        fields = [
            "id",
            "name",
            "location",
            "start",
            "end",
            "info",
            "attendance_complete",
            "open_competitions",
        ]


class CompetitionCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = CompetitionCategory
        fields = ["id", "name", "parent"]


class EventSerializer(serializers.ModelSerializer):
    location = LocationSerializer(many=False, read_only=True)
    competitions = CompetitionSerializer(many=True, read_only=True)
    can_edit = serializers.SerializerMethodField()
    can_view_details = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id",
            "name",
            "location",
            "competitions",
            "start",
            "end",
            "created",
            "modified",
            "creator",
            "info",
            "slug",
            "accommodations",
            "can_edit",
            "can_view_details",
        ]
        read_only_fields = ["created", "modified", "creator"]
        # DRF's UniqueForYearValidator makes slug and start required even on
        # partial updates, so uniqueness is checked in validate() instead.
        validators = []

    def _user_may(self, perm, event) -> bool:
        request = self.context.get("request")
        if request is None:
            return False
        return request.user.has_perm(perm, event)

    def get_can_edit(self, event) -> bool:
        """Whether the requesting user may edit the event."""
        return self._user_may("competition.change_event", event)

    def get_can_view_details(self, event) -> bool:
        """
        Whether the requesting user may see all details of the event,
        including its applications (observers, admins and staff).
        """
        return self._user_may("competition.view_event", event)

    def validate(self, attrs):
        attrs = super().validate(attrs)
        slug = attrs.get("slug", getattr(self.instance, "slug", None))
        start = attrs.get("start", getattr(self.instance, "start", None))
        if slug is not None and start is not None:
            clashes = Event.objects.filter(slug=slug, start__year=start.year)
            if self.instance is not None:
                clashes = clashes.exclude(pk=self.instance.pk)
            if clashes.exists():
                raise serializers.ValidationError(
                    {"slug": _("Slug must be unique for each calendar year.")}
                )
        return attrs


class EventOverviewSerializer(serializers.ModelSerializer):
    location = LocationSerializer(many=False, read_only=True)

    class Meta:
        model = Event
        fields = [
            "id",
            "name",
            "location",
            "start",
            "end",
        ]


class CompetitionOverviewSerializer(serializers.ModelSerializer):
    event = EventOverviewSerializer(many=False, read_only=True)

    class Meta:
        model = Competition
        fields = [
            "id",
            "event",
            "start",
            "info",
        ]


MAX_COPY_EMAILS = 50


class InvitedRefereeFormSerializer(serializers.Serializer):
    """A referee to invite and their role, `referee` if left out."""

    referee = serializers.PrimaryKeyRelatedField(queryset=Referee.objects.all())
    role = serializers.ChoiceField(
        choices=InvitedReferee.Role.choices,
        required=False,
        default=InvitedReferee.Role.REFEREE,
    )


class InvitationFormSerializer(serializers.Serializer):
    """
    The invitation as prepared by the invitor: the referees to invite, who
    may or may not have applied, each with their role, the e-mail text and
    the further recipients of a copy, users or e-mail addresses. Exactly one
    referee has to be the head referee before the invitation is sent.
    """

    referees = InvitedRefereeFormSerializer(many=True)
    subject = serializers.CharField(max_length=240)
    message = serializers.CharField(allow_blank=True, required=False, default="")
    copy_users = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), many=True, required=False, default=list
    )
    copy_emails = serializers.ListField(
        child=serializers.EmailField(),
        required=False,
        default=list,
        max_length=MAX_COPY_EMAILS,
    )

    def validate_referees(self, entries):
        referees = [entry["referee"] for entry in entries]
        if len(set(referees)) != len(referees):
            raise serializers.ValidationError(
                _("Each referee can be selected only once.")
            )
        heads = [e for e in entries if e["role"] == InvitedReferee.Role.HEAD_REFEREE]
        if len(heads) > 1:
            raise serializers.ValidationError(
                _("Only one head referee can be selected.")
            )
        return [(entry["referee"], entry["role"]) for entry in entries]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        competition = self.context["competition"]
        referees = attrs["referees"]
        locked = locked_referees(
            competition, [r for r, _ in referees], self.context.get("user")
        )
        if locked:
            names = ", ".join(sorted(r.name for r in locked))
            raise serializers.ValidationError(
                {
                    "referees": [
                        _("These referees can't be invited: %(names)s.")
                        % {"names": names}
                    ]
                }
            )
        if self.context.get("send"):
            if not referees:
                raise serializers.ValidationError(
                    {"referees": [_("Select at least one referee.")]}
                )
            if not any(
                role == InvitedReferee.Role.HEAD_REFEREE for _, role in referees
            ):
                raise serializers.ValidationError(
                    {"head_referee": [_("Select the head referee.")]}
                )
        return attrs


class InvitationApplicationSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source="user.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    has_email = serializers.SerializerMethodField()
    selectable = serializers.SerializerMethodField()

    class Meta:
        model = Application
        fields = [
            "id",
            "user",
            "name",
            "status",
            "status_display",
            "created",
            "has_email",
            "selectable",
        ]

    def get_has_email(self, application) -> bool:
        return bool(application.user.user.email)

    def get_selectable(self, application) -> bool:
        return application.status in self.context["invitable"]


def _invitation_data(invitation):
    if invitation is None:
        return None
    return {
        "id": invitation.pk,
        "subject": invitation.subject,
        "message": invitation.message,
        "referees": [
            {"referee": row.application.user_id, "role": row.role}
            for row in invitation.invited_referees.select_related(
                "application"
            ).order_by("pk")
        ],
        "copy_users": [u.pk for u in invitation.send_copy.all()],
        "copy_emails": invitation.copy_emails,
        "created": invitation.created,
        "modified": invitation.modified,
        "sent": invitation.sent,
        "emailed": invitation.emailed,
    }


def received_invitation(invitation, application=None):
    """
    A sent invitation as its invited referees read it: the e-mail without
    its further recipients, the invited referees grouped by role and the
    role of the given application in it.
    """
    competition = invitation.competition
    event = competition.event
    sender = invitation.sender
    role = None
    if application is not None:
        row = invitation.invited_referees.filter(application=application).first()
        role = row.role if row is not None else None
    return {
        "subject": invitation.subject,
        "message": invitation.message,
        "sent": invitation.sent,
        "sender": (sender.get_full_name() or sender.username) if sender else None,
        "is_update": invitation.previous_invitation_id is not None,
        "event_name": event.name,
        "location": str(event.location),
        "address": str(event.location.address),
        "start": competition.start,
        "end": competition.start + competition.duration,
        "info": competition.info,
        "role": role,
        "role_display": str(InvitedReferee.Role(role).label) if role else None,
        "groups": [
            {
                "role": group["role"],
                "label": str(group["label"]),
                "referees": [r.name for r in group["referees"]],
            }
            for group in grouped_referees(invitation)
        ],
    }


def invitation_overview(competition, user=None):
    """
    What the invitation page shows: the competition, the draft (or the
    invitation sent last as starting point), the last sent invitation and
    all applications.
    """
    current = draft(competition)
    sent = latest_sent(competition)
    applications = competition.applications.select_related("user__user").order_by(
        "-status", "created"
    )
    if current is not None:
        invitation = _invitation_data(current)
    elif sent is not None:
        invitation = {
            **_invitation_data(sent),
            "id": None,
            "sent": None,
            "emailed": True,
        }
    else:
        invitation = {
            "id": None,
            "subject": default_subject(competition),
            "message": "",
            "referees": [
                {"referee": a.user_id, "role": InvitedReferee.Role.REFEREE.value}
                for a in applications
                if a.status in (Application.Status.SELECTED, Application.Status.INVITED)
            ],
            "copy_users": [],
            "copy_emails": [],
            "created": None,
            "modified": None,
            "sent": None,
            "emailed": True,
        }
    event = competition.event
    return {
        "competition": {
            "id": competition.pk,
            "event": event.pk,
            "event_name": event.name,
            "location": event.location.name,
            "start": competition.start,
            "end": competition.start + competition.duration,
            "info": competition.info,
            "invitor": competition.invitor_id,
            "referees": competition.referees,
        },
        "roles": [
            {"value": role.value, "label": str(role.label)} for role in ROLE_ORDER
        ],
        "invitation": invitation,
        "last_sent": _invitation_data(sent),
        "applications": InvitationApplicationSerializer(
            applications, many=True, context={"invitable": invitable_statuses(user)}
        ).data,
    }


class NewLocationSerializer(serializers.ModelSerializer):
    address = AddressSerializer()

    class Meta:
        model = Location
        fields = ["name", "description", "address"]
        extra_kwargs = {"description": {"required": False, "allow_blank": True}}


class NestedCompetitionSerializer(serializers.ModelSerializer):
    """
    A competition (tournament day) saved together with its event. When
    editing an event, existing days carry their `id`; days without one are
    new.
    """

    id = serializers.IntegerField(required=False, allow_null=True)
    category = serializers.PrimaryKeyRelatedField(
        queryset=CompetitionCategory.objects.all(), many=True, allow_empty=False
    )

    class Meta:
        model = Competition
        fields = [
            "id",
            "invitor",
            "minimum_level",
            "desired_level",
            "start",
            "duration",
            "competition_fields",
            "category",
            "info",
            "referees",
            "observers",
            "application",
            "application_open",
            "application_close",
        ]

    def validate(self, attrs):
        attrs = super().validate(attrs)
        opens = attrs.get("application_open")
        closes = attrs.get("application_close")
        if opens is not None and closes is not None and opens > closes:
            raise serializers.ValidationError(
                {"application_close": _("Registration must close after it opens.")}
            )
        if closes is not None and closes > attrs["start"]:
            raise serializers.ValidationError(
                {"application_close": _("Registration must close before the start.")}
            )
        if attrs["duration"].total_seconds() <= 0:
            raise serializers.ValidationError(
                {"duration": _("The duration must be positive.")}
            )
        return attrs


class EventFormSerializer(serializers.ModelSerializer):
    """
    Create or edit an event together with all its competitions in one
    request.

    The location is either an existing one (`location`) or a new one
    (`new_location`). Start and end of the event are taken from its
    competitions. When editing, competitions missing from the request are
    deleted, unless someone applied for them.
    """

    location = serializers.PrimaryKeyRelatedField(
        queryset=Location.objects.all(), required=False, allow_null=True
    )
    new_location = NewLocationSerializer(required=False, write_only=True)
    competitions = NestedCompetitionSerializer(many=True, allow_empty=False)

    class Meta:
        model = Event
        fields = [
            "id",
            "name",
            "location",
            "new_location",
            "info",
            "start",
            "end",
            "slug",
            "competitions",
        ]
        read_only_fields = ["start", "end", "slug"]
        extra_kwargs = {"info": {"required": False, "allow_blank": True}}
        # The slug is derived from the name and made unique in Event.create.
        validators = []

    def validate(self, attrs):
        attrs = super().validate(attrs)
        has_existing = attrs.get("location") is not None
        has_new = attrs.get("new_location") is not None
        if has_existing == has_new:
            raise serializers.ValidationError(
                {"location": _("Choose an existing location or enter a new one.")}
            )
        return attrs

    @staticmethod
    def _location(validated_data):
        new_location = validated_data.pop("new_location", None)
        if new_location is not None:
            address = Address.objects.create(**new_location.pop("address"))
            validated_data["location"] = Location.objects.create(
                address=address, **new_location
            )

    @staticmethod
    def _period(competitions):
        start = min(c["start"] for c in competitions)
        end = max(c["start"] + c["duration"] for c in competitions)
        return start, end

    @transaction.atomic
    def create(self, validated_data):
        competitions = validated_data.pop("competitions")
        self._location(validated_data)
        start, end = self._period(competitions)
        event = Event.create(start=start, end=end, **validated_data)
        for data in competitions:
            data.pop("id", None)
            categories = data.pop("category")
            competition = Competition.objects.create(event=event, **data)
            competition.category.set(categories)
        return event

    @transaction.atomic
    def update(self, instance, validated_data):
        competitions = validated_data.pop("competitions")
        self._location(validated_data)
        existing = {c.pk: c for c in instance.competitions.all()}
        ids = [c.get("id") for c in competitions if c.get("id") is not None]
        if any(pk not in existing for pk in ids) or len(ids) != len(set(ids)):
            raise serializers.ValidationError(
                {
                    "competitions": [
                        _("A competition day does not belong to this event.")
                    ]
                }
            )
        removed = [c for pk, c in existing.items() if pk not in ids]
        if any(c.applications.exists() for c in removed):
            raise serializers.ValidationError(
                {
                    "competitions": [
                        _("A competition day with applications cannot be removed.")
                    ]
                }
            )

        # The slug stays, so links to the event keep working.
        for field in ("name", "info", "location"):
            if field in validated_data:
                setattr(instance, field, validated_data[field])
        instance.start, instance.end = self._period(competitions)
        instance.save()

        for competition in removed:
            competition.delete()
        for data in competitions:
            pk = data.pop("id", None)
            categories = data.pop("category")
            if pk is None:
                competition = Competition.objects.create(event=instance, **data)
            else:
                competition = existing[pk]
                for field, value in data.items():
                    setattr(competition, field, value)
                competition.save()
            competition.category.set(categories)
        return instance

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # With the context, or the fields that depend on the user are empty.
        data["competitions"] = CompetitionSerializer(
            instance.competitions.all(), many=True, context=self.context
        ).data
        return data


class GradeSerializer(serializers.ModelSerializer):
    """
    A grade as the requesting user may see it: the notes they may not read
    are left out (see competition.grades). The `can_edit_*` flags tell which
    parts the user may change.
    """

    event_name = serializers.SerializerMethodField()
    event_start = serializers.SerializerMethodField()
    examinations = serializers.SerializerMethodField()
    referee_name = serializers.CharField(source="referee.name", read_only=True)
    entered_by_name = serializers.SerializerMethodField()
    grade = serializers.DecimalField(
        max_digits=4,
        decimal_places=2,
        min_value=grades.MIN_GRADE,
        max_value=grades.MAX_GRADE,
        allow_null=True,
    )
    can_edit_grade = serializers.SerializerMethodField()
    can_edit_admin_note = serializers.SerializerMethodField()
    can_edit_personal_note = serializers.SerializerMethodField()

    class Meta:
        model = Grade
        fields = [
            "id",
            "event",
            "event_name",
            "event_start",
            "referee",
            "referee_name",
            "grade",
            "entered_by",
            "entered_by_name",
            "examinations",
            "created",
            "modified",
            "admin_note",
            "feedback_note",
            "personal_note",
            "can_edit_grade",
            "can_edit_admin_note",
            "can_edit_personal_note",
        ]
        read_only_fields = ["event", "referee", "entered_by", "created", "modified"]

    def _user(self):
        if "user" in self.context:
            return self.context["user"]
        request = self.context.get("request")
        return request.user if request is not None else None

    def get_event_name(self, grade) -> str | None:
        return grade.event.name if grade.event is not None else None

    def get_event_start(self, grade) -> str | None:
        if grade.event is None:
            return None
        return serializers.DateTimeField().to_representation(grade.event.start)

    def get_examinations(self, grade) -> list[dict]:
        """The exams this grade counts for."""
        return [
            {
                "id": exam.pk,
                "license": exam.license_id,
                "license_name": exam.license.name,
                "date": exam.date,
                "passed": exam.passed,
            }
            for exam in grade.examinations.all()
        ]

    def get_entered_by_name(self, grade) -> str | None:
        user = grade.entered_by
        if user is None:
            return None
        return user.get_full_name() or user.username

    def get_can_edit_grade(self, grade) -> bool:
        return grades.can_change_grade(self._user(), grade)

    def get_can_edit_admin_note(self, grade) -> bool:
        return grades.can_see_admin_note(self._user(), grade)

    def get_can_edit_personal_note(self, grade) -> bool:
        return grades.can_edit_personal_note(self._user(), grade)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        user = self._user()
        if not grades.can_see_admin_note(user, instance):
            data.pop("admin_note")
        if not grades.can_see_feedback_note(user, instance):
            data.pop("feedback_note")
        if not grades.can_edit_personal_note(user, instance):
            data.pop("personal_note")
        return data


class AttendanceEntrySerializer(serializers.Serializer):
    """Step 1: whether a listed referee attended, didn't show up or cancelled."""

    application = serializers.IntegerField()
    attendance = serializers.ChoiceField(choices=attendance.CHOICES)


def _unique_applications(entries):
    ids = [entry["application"] for entry in entries]
    if len(set(ids)) != len(ids):
        raise serializers.ValidationError(_("Each referee can be listed only once."))
    return entries


class AttendanceFormSerializer(serializers.Serializer):
    """Step 1: the attendance of the listed referees and those to add."""

    referees = AttendanceEntrySerializer(many=True)
    add = serializers.PrimaryKeyRelatedField(
        queryset=Referee.objects.select_related("user"),
        many=True,
        required=False,
        default=list,
    )

    def validate_referees(self, entries):
        return _unique_applications(entries)


class ExamResultSerializer(serializers.Serializer):
    """
    The result of an exam candidate, recorded with the grades. The notes
    are those of the grade the exam links to.
    """

    license = serializers.PrimaryKeyRelatedField(queryset=RefereeLicense.objects.all())
    passed = serializers.BooleanField()


class GradeEntrySerializer(serializers.Serializer):
    """
    Step 2: the grade of a referee who attended, a number or null for none,
    the notes and, for exam candidates, the exam result (null removes it).
    A grade without a value keeps its notes; without notes either it goes.
    Keys left out stay as they are.
    """

    application = serializers.IntegerField()
    grade = serializers.DecimalField(
        max_digits=4,
        decimal_places=2,
        min_value=grades.MIN_GRADE,
        max_value=grades.MAX_GRADE,
        allow_null=True,
        required=False,
    )
    feedback_note = serializers.CharField(allow_blank=True, required=False)
    admin_note = serializers.CharField(allow_blank=True, required=False)
    exam = ExamResultSerializer(allow_null=True, required=False)


class GradesFormSerializer(serializers.Serializer):
    referees = GradeEntrySerializer(many=True)

    def validate_referees(self, entries):
        return _unique_applications(entries)


def _exam_data(exam):
    if exam is None:
        return None
    return {
        "id": exam.pk,
        "license": exam.license_id,
        "license_name": exam.license.name,
        "passed": exam.passed,
    }


def attendance_overview(competition, user):
    """
    What both steps of the attendance show: the competition and the
    referees on the attendance list by surname (see
    competition.attendance), with their attendance, their grade for the
    event, the exam recorded for the competition and what the user may do.
    """
    event = competition.event
    rows = attendance.attendance_rows(competition)
    referee_ids = [row.referee.pk for row in rows]
    event_grades = {
        g.referee_id: g
        for g in Grade.objects.filter(event=event, referee__in=referee_ids)
        .select_related("event", "referee__user", "entered_by")
        .prefetch_related("examinations__license")
    }
    exams = {
        exam.candidate_id: exam
        for exam in competition.examinations.select_related("license")
    }
    other_days = set(
        Application.objects.filter(
            competition__event=event,
            user__in=referee_ids,
            status=Application.Status.PARTICIPATED,
        )
        .exclude(competition=competition)
        .values_list("user_id", flat=True)
    )
    context = {"user": user}
    referees = []
    for row in rows:
        application = row.application
        referee = row.referee
        grade = event_grades.get(referee.pk)
        referees.append(
            {
                "application": application.pk,
                "referee": referee.pk,
                "name": referee.name,
                "role": row.role,
                "role_display": row.role_display,
                "invited": row.invited,
                "status": application.status,
                "status_display": str(application.get_status_display()),
                "attendance": row.attendance,
                "attended_other_day": referee.pk in other_days,
                "can_grade": grades.can_grade(user, event, referee),
                "grade": (
                    GradeSerializer(grade, context=context).data
                    if grade is not None
                    else None
                ),
                "exam": _exam_data(exams.get(referee.pk)),
                "next_license": (
                    license.pk
                    if row.role == InvitedReferee.Role.EXAM_CANDIDATE
                    and (license := attendance.next_license(referee)) is not None
                    else None
                ),
            }
        )
    return {
        "competition": {
            "id": competition.pk,
            "event": event.pk,
            "event_name": event.name,
            "start": competition.start,
            "end": competition.start + competition.duration,
            "days": event.competitions.count(),
            "desired_level": competition.desired_level_id,
        },
        "can_edit_admin_note": grades.can_edit_admin_note(user, event),
        # The licenses whose exams the user may record.
        "examinable_licenses": list(
            examinable_licenses(user).values_list("pk", flat=True)
        ),
        "referees": referees,
    }
