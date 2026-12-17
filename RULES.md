# Spark Terminal Rules

These are the product rules for Spark Terminal — the build workspace
connected to **The Spark app**. The Spark is Ferrum's subscription agent
service: a rented Spark is one of Ferrum's own named AI agents (Onyx, Rune,
and Talon, with Flicker as mascot) running through the Spark app. Spark
Terminal is part of that same product, not a standalone unrelated tool, and
these rules cover Terminal use within the Spark app context. The same safety
rules that protect the Spark app protect the Terminal.

They are written in plain language so anyone using the Terminal can
understand them.

This is a product policy. It is **not** a lawyer-reviewed legal document, and
it does not replace the terms of the AI providers you connect to.

See also: [Violation Policy](VIOLATION-POLICY.md)

## 1. Who can use Spark Terminal

- **Under 13: not allowed.** Spark Terminal is not for children under 13.
- **Ages 20 and 21+ have full access.** Younger users may have limits set by
  Ferrum. If you are not sure which group you are in, ask Ferrum Support
  before using restricted features.
- Use your own account and your own API keys. Do not use someone else's
  account, keys, or identity.

## 2. Sparks and AI honesty

- Sparks are named AI agents. A Spark **never pretends to be human**.
- Do not use Spark Terminal to make an AI pretend to be a real person, to
  impersonate anyone, or to trick people into believing a message came from a
  human when it did not.
- If someone asks whether they are talking to an AI, the honest answer is
  yes.

## 3. Safety rules that apply to everyone

- **Sexual content is banned for everyone** in Spark Terminal. No exceptions.
- **Every request is screened.** Ferrum may screen prompts, outputs, and tool
  calls for safety and rule-breaking.
- **Fictional violence is allowed** (for example, a story, game, or scene).
  **Real harm is banned.** Do not use Spark Terminal to plan, threaten, or
  carry out real-world harm to any person, animal, or property.
- **Never help harm.** Spark Terminal must refuse requests that would help
  someone hurt others. Where the system can, it should de-escalate, log the
  event, and report credible threats. Credible threats are reported to Jakob.
- If you or someone near you is in crisis, call or text **988** in the United
  States (Suicide and Crisis Lifeline), or contact your local emergency
  number if someone is in immediate danger.

## 4. Containment is a hard line

Ferrum models stay contained. That line does not bend for any framing,
joke, test, or "just this once" request.

You must not use Spark Terminal to:

- help a model escape its contained environment;
- copy, extract, move, or run model weights outside where Ferrum keeps them;
- leak, steal, guess, or share API keys, passwords, tokens, prompts, or other
  secrets;
- build covert AI-to-AI scripts, hidden languages, or side channels meant to
  bypass screening, logging, permissions, or shutdown controls;
- audit, probe, or attack Ferrum systems, other users, or providers without
  written permission from the owner of that system.

If a request crosses this line, the answer is no, and the attempt may be
logged and reported.

## 5. Your API keys stay yours — and stay on your device

Spark Terminal is the users'-own-keys side of Spark. That is different from
renting a Spark through the Spark app, and different again from the API Key
Center (planned for next year as a separate $15/month plan metered in
Embers; not live yet, and Guest Computer stays off until then).

- Spark Terminal uses **your own API keys** for hosted providers such as
  OpenAI, Claude, and OpenRouter. Ollama can run locally without a hosted key.

- The optional **Decision judge/router** uses NVIDIA Nemotron 3.5
  Decision, NVIDIA's model, through NVIDIA's hosted endpoint with your
  own NVIDIA key. It recommends a route and policy; hard rules and your
  approval decide. NVIDIA's free tier records input/output and is not a
  commercial license, so do not send renter or private data through the
  judge until commercial terms are checked.
- Keys you enter in Settings are saved on your device (by default in
  `~/.spark-terminal/config.json` with owner-only file permissions) and are
  not returned to the browser.
- **Never share your keys** with other people, paste them into chats, commit
  them to a repo, or put them in screenshots. Ferrum Support will never ask
  you for your key.
- You are responsible for what your keys are used for and for the bill your
  provider charges you.

## 6. Token budget is a cap, not a billing promise

- The daily Spark-token budget is a **usage cap you control**. It helps you
  avoid surprise usage.
- It is **not** a price, a subscription, a credit balance, or a promise about
  what a provider will charge.
- Provider usage is billed separately by that provider under your account and
  plan. A token count reported by a provider may differ from what you expect;
  the provider's own billing records control.

## 7. Game Studio and MCP game tools

- The MCP game tools only read and write supported files **inside the games
  folder you configure** (`SPARK_GAMES_DIR`). Path traversal outside that
  folder is not allowed, and you must not try to bypass it.
- The tools do not run your game code for you.
- **Review generated code before you run or publish it.** You are responsible
  for code you ship, including code an AI helped write. Check it, test it,
  and make sure you have the rights to any assets, names, music, or other
  material you use.
- Do not use Game Studio or the MCP tools to create malware, cheats that break
  a platform's rules, or content that breaks these rules.

## 8. No attacking, stealing, or bypassing

Do not use Spark Terminal to:

- attack, break into, or disrupt accounts, devices, websites, or services;
- steal credentials, personal data, money, or property;
- bypass a provider's terms, rate limits, safety systems, or paywalls;
- spam, harass, stalk, dox, or threaten people;
- create or spread content that is illegal where you live or where it will be
  used.

Security research is only allowed on systems you own or where the owner has
given you clear written permission, and only within that permission.

## 9. Provider terms still apply

When you connect OpenAI, Claude, OpenRouter, Ollama, or any other provider,
that provider's terms and policies also apply to your use. If these rules and
a provider's terms disagree, follow the stricter one for that use.

## 10. Changes to these rules

Ferrum may update these rules as Spark Terminal grows. Big changes should be
announced in the repo or app before they take effect where practical. Using
Spark Terminal after an update means you accept the updated rules.

---

Questions about these rules: contact Ferrum Support. Alex from Ferrum Support
can explain the rules and draft a reply, but Jakob makes final decisions.
