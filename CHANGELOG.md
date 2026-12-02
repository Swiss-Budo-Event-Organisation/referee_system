# Changelog

All notable changes to SwissRef are listed here. Versions follow [Semantic Versioning](https://semver.org); the backend writes pre-releases in the form of [PEP 440](https://peps.python.org/pep-0440/) (`0.2.0a1` for `0.2.0-alpha.1`).

## 0.2.0-alpha.1

The first alpha release. SwissRef is still a work in progress: features, structure and setup can change without notice.

### Features

- **Events and applications:** referees apply for events and their competitions; their own applications can be filtered, paged and searched on a page of their own.
- **Invitations:** organisers select applicants, add referees with roles, and send the invitation by e-mail, or mark it as sent and copy the e-mail text.
- **After the event:** a list of past events with open attendance, where organisers confirm attendance and grade the referees.
- **User management:** a user list, and creating, editing and deleting users.
- **Accounts:** log in with django-allauth and JWTs, with optional two-factor authentication; registration and login are protected against bots.
- **Languages:** the interface and the e-mails are in English, German and French; the language and the theme are saved on the account.
- **Interface:** a frontend in line with the design guideline, usable on phones and checked for accessibility; the footer shows the version.

### Operations

- Docker setup for development and production, with healthchecks and limited secrets; Valkey instead of Redis; the backend served from a domain of its own.
- CI runs the backend tests on SQLite and Postgres, checks for missing migrations, lints, formats and tests the frontend, and builds and smoke-tests the production stack.
