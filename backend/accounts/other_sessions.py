"""
Logging out every other session of the user, through allauth's app client.

allauth.usersessions keeps a record of each login's session. Its flow
end_other_sessions deletes the other sessions of the user, and with them
their tokens: they are checked against their session (stateful validation).
That covers the admin's login as well.

The device that asks stays logged in, but not with its old tokens: a copy of
them may be what the user wants to get rid of. So its session gets a new key
first, which revokes the old tokens, and the response carries a fresh pair
for the new key. Its refresh token goes into the cookie
(accounts.refresh_cookie).
"""

from allauth.headless import app_settings as headless_settings
from allauth.headless.base.views import AuthenticatedAPIView
from allauth.headless.constants import Client
from allauth.headless.internal.restkit.response import APIResponse
from allauth.usersessions.internal.flows.sessions import end_other_sessions
from allauth.usersessions.models import UserSession


class EndOtherSessionsView(AuthenticatedAPIView):
    def delete(self, request, *args, **kwargs):
        # request.session is the session of the tokens the request came with.
        request.session.cycle_key()
        # The record of the old key no longer counts as current, so it ends
        # with the others.
        end_other_sessions(request, request.user)
        UserSession.objects.create_from_request(request)
        tokens = headless_settings.TOKEN_STRATEGY.create_access_token_payload(request)
        return APIResponse(request, meta=tokens)


end_other_sessions_view = EndOtherSessionsView.as_api_view(client=Client.APP)
