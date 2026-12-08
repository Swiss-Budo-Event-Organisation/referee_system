"""
allauth's JWT token strategy, with the login's server-side session kept as
long as its refresh token.

The tokens are checked against the session (stateful validation), so a
refresh token only works while its session exists. Django ends sessions
after SESSION_COOKIE_AGE (two weeks), which would cut a login short of the
refresh token's lifetime. So the session of an app login gets the refresh
token's lifetime instead. It is counted from each save of the session, and
every refresh saves it, as the refresh token is rotated.

The admin's sessions keep SESSION_COOKIE_AGE.
"""

from allauth.headless import app_settings
from allauth.headless.tokens.strategies.jwt import JWTTokenStrategy as Base


class JWTTokenStrategy(Base):
    def create_access_token_payload(self, request):
        payload = super().create_access_token_payload(request)
        if payload is not None:
            request.session.set_expiry(app_settings.JWT_REFRESH_TOKEN_EXPIRES_IN)
        return payload
