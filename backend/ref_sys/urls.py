"""The URLs of the project: the admin, the API and the login (allauth)."""

from django.apps import apps
from django.contrib import admin
from django.urls import include
from django.urls import path

from accounts.login_guard import login
from accounts.password_change import change_password

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("api.urls")),
    # Login, second factors and tokens (django-allauth, headless). The
    # password change comes first: it also hands out new tokens. So does the
    # login, which is guarded against bots.
    path(
        "_allauth/app/v1/account/password/change",
        change_password,
        name="change-password",
    ),
    path("_allauth/app/v1/auth/login", login, name="login"),
    path("_allauth/", include("allauth.headless.urls")),
]

if apps.is_installed("debug_toolbar"):
    urlpatterns += [path("__debug__/", include("debug_toolbar.urls"))]

if apps.is_installed("silk"):
    urlpatterns += [path("silk/", include("silk.urls", namespace="silk"))]
