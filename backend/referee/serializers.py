from rest_framework import serializers

from helper.serializers import public_address
from referee.models import Examination
from referee.models import Referee
from referee.models import RefereeLicense


class ExamGradeMixin:
    """
    The grade of an examination, none by default: `grade` links an
    existing grade of the candidate. `grade_value` shows its number, read
    only.
    """

    def validate(self, attrs):
        attrs = super().validate(attrs)
        grade = attrs.get("grade")
        candidate = attrs.get("candidate", getattr(self.instance, "candidate", None))
        if grade is not None and candidate is not None:
            if grade.referee_id != candidate.pk:
                raise serializers.ValidationError(
                    {"grade": ["The grade must belong to the candidate."]}
                )
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        grade = instance.grade
        data["grade_value"] = (
            serializers.DecimalField(max_digits=4, decimal_places=2).to_representation(
                grade.grade
            )
            if grade is not None
            else None
        )
        return data


class ExaminationSerializer(ExamGradeMixin, serializers.ModelSerializer):
    def validate_address(self, address):
        return public_address(address)

    class Meta:
        model = Examination
        fields = [
            "id",
            "candidate",
            "license",
            "chief_examiner",
            "date",
            "address",
            "grade",
            "passed",
            "note_internal",
            "note_external",
        ]


class OwnExaminationSerializer(ExamGradeMixin, serializers.ModelSerializer):
    """
    An examination as its candidate sees it, without the internal note
    meant for the examination committee.
    """

    class Meta:
        model = Examination
        fields = [
            "id",
            "candidate",
            "license",
            "chief_examiner",
            "date",
            "address",
            "grade",
            "passed",
            "note_external",
        ]
        read_only_fields = fields


class RefereeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Referee
        fields = [
            "id",
            "address",
            "dob",
            "iban",
            "phone",
            "mobile",
            "share_email",
            "share_phone",
            "share_mobile",
            "share_dob",
            "share_address",
        ]
        read_only_fields = ["id"]


class RefereeLicenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = RefereeLicense
        fields = ["id", "name", "parent"]


class RefereeOptionSerializer(serializers.ModelSerializer):
    """
    Just enough of a referee to pick them in a form.
    """

    name = serializers.CharField(read_only=True)

    class Meta:
        model = Referee
        fields = ["id", "user", "name"]
