# Gateway configuration

`gateways.json` lists every OpenAI-compatible model gateway `services/model-gateway`
knows how to call. Add a new gateway by adding an entry here — no code change,
no rebuild, just restart `model-gateway` (or wait for its next config reload).

```json
{
  "id": "litellm",              // used as the evidence platform + in API calls
  "displayName": "LiteLLM (local)",
  "type": "openai-compatible",  // the only type model-gateway supports today
  "baseUrl": "http://host.docker.internal:4000",
  "apiKeyEnv": "LITELLM_API_KEY", // name of an env var holding the key — never the key itself
  "defaultModel": "local-qwen"
}
```

The API key itself is never written here — `apiKeyEnv` names an environment
variable (set on the `model-gateway` container in `docker-compose.yml`) that
holds it. This keeps secrets out of a file that gets committed.

To add Hermes once its `hermes proxy` OAuth login is set up:

```json
{
  "id": "hermes",
  "displayName": "Hermes (Nous Portal)",
  "type": "openai-compatible",
  "baseUrl": "http://host.docker.internal:<hermes-proxy-port>",
  "apiKeyEnv": "HERMES_PROXY_API_KEY",
  "defaultModel": "<model name hermes proxy exposes>"
}
```
