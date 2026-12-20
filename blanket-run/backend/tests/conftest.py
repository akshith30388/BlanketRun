import pytest


@pytest.fixture(autouse=True)
def demo_mode_for_tests(monkeypatch):
    monkeypatch.setenv('DEMO_MODE', 'true')
    monkeypatch.setenv('ENVIRONMENT_NAME', 'demo')
    monkeypatch.setenv('COGNITO_APP_CLIENT_ID', 'test-client-id')
