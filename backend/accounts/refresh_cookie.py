"""
The refresh token in an HttpOnly cookie instead of the response body.

allauth's app client hands out the JWTs in the response body: in meta once a
login is complete, and in data from tokens/refresh. A refresh token the app
kept itself could be read by any script on the page, so an XSS bug could
steal it. This middleware keeps it in a cookie that scripts can't read:

- A response that hands out a refresh token sets the cookie and drops the
  token from its body. In its place the body says until when the token is
  valid (refresh_token_expires_at, in seconds since the epoch), so the app
  knows whether somebody is logged in.
- tokens/refresh takes the token from the cookie when the body has none. Such
  a request needs the X-Requested-With header: a form on another site can't
  send it, and a script from another origin only once CORS allowed it.
  SameSite=Strict already keeps the cookie off requests from other sites.
- Logging out deletes the cookie.

The cookie is HttpOnly, SameSite=Strict, Secure outside development, and only
sent to tokens/refresh. It lasts as long as the refresh token, so the login
survives closing the app. An API on a subdomain of the frontend's domain is
the same site, so the cookie works there as well.

A refresh token in the body is still accepted, from logins made before the
cookie: the app moves it into the cookie with its next refresh.
"""

import json
import time

import jwt
from django.conf import settings
from django.http import JsonResponse
from django.urls import reverse

COOKIE_NAME = "refresh_token"
CSRF_HEADER = "X-Requested-With"
EXPIRES_AT = "refresh_token_expires_at"


def _json(content: bytes) -> dict | None:
    try:
        data = json.loads(content or b"{}")
    except (UnicodeDecodeError, json.JSONDecodeError, RecursionError):
        return None
    return data if isinstance(data, dict) else None


def _expires_at(token: str) -> int:
    """When the token expires; it comes from allauth, so it isn't verified."""
    try:
        exp = jwt.decode(token, options={"verify_signature": False}).get("exp")
    except jwt.PyJWTError:
        exp = None
    if isinstance(exp, int | float):
        return int(exp)
    return int(time.time()) + settings.HEADLESS_JWT_REFRESH_TOKEN_EXPIRES_IN


class RefreshTokenCookieMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        refresh_path = reverse("headless:app:tokens:refresh")
        logout_path = reverse("headless:app:account:current_session")
        is_refresh = request.path == refresh_path and request.method == "POST"

        if is_refresh:
            refusal = self.add_cookie_token(request)
            if refusal is not None:
                return refusal

        response = self.get_response(request)

        if request.path == logout_path and request.method == "DELETE":
            response.delete_cookie(COOKIE_NAME, path=refresh_path, samesite="Strict")
        elif request.path.startswith(refresh_path.removesuffix("tokens/refresh")):
            self.move_token_to_cookie(response, refresh_path, is_refresh)
        return response

    @staticmethod
    def add_cookie_token(request) -> JsonResponse | None:
        """Puts the cookie's token into a refresh request without one."""
        data = _json(request.body)
        if data is not None and data.get("refresh_token"):
            return None
        if CSRF_HEADER not in request.headers:
            return JsonResponse(
                {
                    "status": 403,
                    "errors": [
                        {
                            "code": "csrf_header_missing",
                            "message": f"The {CSRF_HEADER} header is missing.",
                        }
                    ],
                },
                status=403,
            )
        token = request.COOKIES.get(COOKIE_NAME)
        if token:
            # Read by allauth's view in place of the sent body.
            request._body = json.dumps(
                {**(data or {}), "refresh_token": token}
            ).encode()
        return None

    @staticmethod
    def move_token_to_cookie(response, refresh_path: str, is_refresh: bool) -> None:
        if "application/json" not in response.get("Content-Type", ""):
            return
        body = _json(response.content)
        if body is None:
            return
        # A login hands out the tokens in meta, tokens/refresh in data.
        holder = body.get("data") if is_refresh else body.get("meta")
        if not isinstance(holder, dict) or not holder.get("refresh_token"):
            return
        token = holder.pop("refresh_token")
        expires_at = _expires_at(token)
        holder[EXPIRES_AT] = expires_at
        response.content = json.dumps(body)
        response.set_cookie(
            COOKIE_NAME,
            token,
            max_age=max(expires_at - int(time.time()), 0),
            path=refresh_path,
            secure=settings.REFRESH_TOKEN_COOKIE_SECURE,
            httponly=True,
            samesite="Strict",
        )
