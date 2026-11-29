"""
URL configuration for ref_sys project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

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
