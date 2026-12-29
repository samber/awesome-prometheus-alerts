"""Creates one success and one failure of every event behind the metrics."""
import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = "http://keycloak:8080/realms/fixture"
OIDC = BASE + "/protocol/openid-connect"
REDIRECT = "http://localhost/callback"
AUTHORIZE = {"client_id": "app", "response_type": "code", "scope": "openid", "redirect_uri": REDIRECT}
PASSWORD = "fake-password"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


opener = urllib.request.build_opener(NoRedirect)


def call(url, data=None, cookies=None):
    """Returns status, headers and body. Cookies are handled by hand: they are Secure, the fixture is HTTP."""
    body = urllib.parse.urlencode(data).encode() if data else None
    request = urllib.request.Request(url, body)
    if cookies:
        request.add_header("Cookie", "; ".join(f"{k}={v}" for k, v in cookies.items()))
    try:
        response = opener.open(request, timeout=30)
    except urllib.error.HTTPError as error:
        response = error
    if cookies is not None:
        for header in response.headers.get_all("Set-Cookie") or []:
            name, value = header.split(";")[0].split("=", 1)
            cookies[name] = value
    return response.status, response.headers, response.read().decode()


def token(**form):
    status, _, body = call(OIDC + "/token", {"client_id": "app", **form})
    print("token", form["grant_type"], status)
    return json.loads(body)


def submit(page_url, form):
    """Loads a Keycloak login or registration page and posts its form."""
    cookies = {}
    _, _, page = call(page_url, cookies=cookies)
    action = html.unescape(re.search(r'action="([^"]+)"', page).group(1))
    status, headers, _ = call(action.replace("http://localhost:8080", "http://keycloak:8080"), form, cookies)
    location = headers.get("Location", "")
    print("form", status, location[:60])
    return urllib.parse.parse_qs(urllib.parse.urlsplit(location).query)


while True:
    try:
        if call(BASE + "/metrics")[0] == 200:
            break
    except OSError:
        pass
    time.sleep(2)

tokens = token(grant_type="password", username="alice", password=PASSWORD, scope="openid")
token(grant_type="password", username="alice", password="wrong")
token(grant_type="refresh_token", refresh_token=tokens["refresh_token"])
token(grant_type="refresh_token", refresh_token="not-a-token")

login = OIDC + "/auth?" + urllib.parse.urlencode(AUTHORIZE)
code = submit(login, {"username": "alice", "password": PASSWORD})["code"][0]
for _ in range(2):  # the second exchange of the same code fails
    token(grant_type="authorization_code", code=code, redirect_uri=REDIRECT)

register = OIDC + "/registrations?" + urllib.parse.urlencode(AUTHORIZE)
user = {"username": f"bob{int(time.time())}", "firstName": "Bob", "lastName": "Fixture",
        "password": PASSWORD, "password-confirm": PASSWORD}
submit(register, {**user, "email": user["username"] + "@example.com"})
submit(register, {**user, "email": "not-an-email", "password-confirm": "mismatch"})
