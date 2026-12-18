# Spark Terminal Violation Policy

This policy explains what happens when someone breaks the
[Spark Terminal Rules](RULES.md). Spark Terminal is connected to The Spark
app, so enforcement here protects the whole Spark product: a serious
violation in the Terminal can affect access to Spark, and a serious violation
in the Spark app can affect access to the Terminal.

This is a product policy. It is **not** a lawyer-reviewed legal document.

## How enforcement works

Ferrum looks at what happened, how serious it was, whether it was repeated,
and whether anyone was put at risk. Enforcement is graduated for most
violations:

1. **Warning** — a clear notice of which rule was broken and what must change.
2. **Temporary restriction** — some features, models, tools, or access may be
   limited for a period of time.
3. **Suspension** — access may be paused while Ferrum reviews what happened,
   or for a set period after review.
4. **Termination** — access may be ended for serious or repeated violations.

Ferrum may skip steps when the violation is serious, repeated, or puts people,
keys, models, or systems at risk. A warning is not promised before a stronger
action.

## Immediate termination

The following can lead to immediate termination, without a warning first:

- any child-safety violation, including sexual content involving a minor or
  trying to get a child under 13 onto the service;
- credible threats of real-world harm;
- containment escape attempts, including trying to copy, extract, move, or
  run model weights outside Ferrum's contained environment;
- key theft or attempted key theft, including stealing, guessing, leaking, or
  selling API keys, passwords, or tokens;
- attacking accounts, devices, or services, or trying to bypass screening,
  logging, permissions, or shutdown controls.

Credible threats and Never-Help-Harm events may be logged, reported, and
brought to Jakob. Where the law requires it, Ferrum may report to the proper
authorities.

## Screening, logging, and retention

- Every request may be screened for safety and rule-breaking.
- Safety and enforcement events may be logged so Ferrum can review what
  happened, stop repeat abuse, and keep people safe.
- **Retention period: to be set by Jakob.** Ferrum has not published a final
  retention period in this policy yet, so this document does not invent one.
  Until Jakob sets it, do not assume logs are kept forever or deleted on a
  specific schedule.
- Logs are for safety, security, and enforcement. Do not put secrets in
  prompts: never paste API keys, passwords, or other people's private
  information into Spark Terminal.

## Appeals

If you believe an enforcement action was a mistake, you may appeal through
Ferrum Support.

- Alex from Ferrum Support can read the appeal, explain the rule involved, and
  draft a reply.
- **Jakob makes the final decision.**
- An appeal does not guarantee the action will be reversed, and Ferrum does
  not promise any outcome or timeline in this policy.
- In your appeal, say what happened, which rule you believe was applied
  wrongly, and what evidence supports your side. Do not include API keys or
  passwords in an appeal.

Appealing in good faith will not be punished. Threats, harassment, or fake
evidence in an appeal may be treated as a separate violation.

## Money, subscriptions, and refunds

- Spark Terminal's token budget is a usage cap, not a billing promise.
  Provider charges are between you and your provider.
- This policy does **not** create a refund right for provider charges, API
  usage, or keys you bought elsewhere.
- The Spark subscription itself connects the same way as on The Spark
  website (https://ferrumfoundry.github.io/the-spark/): regularly $20/month
  plus tax for one Spark or $60/month plus tax for three (Onyx, Rune, and
  Talon), with Black Friday sale prices ($15/month plus tax / $45/month plus
  tax) holding until after Christmas and renewing at the regular price after
  the offer ends. It includes Nova Studios and
  Nova Nexus 3, and subscriptions aren't open yet — nobody is charged until
  they are. Where Spark subscription terms apply, they are
  handled under those terms (cancel anytime, refund within 7 days). Those
  terms do not turn provider API bills into Ferrum refunds.
- The API Key Center is a separate future plan (next year, $15/month metered
  in Embers, not live yet). Nothing in this policy makes it live or creates a
  refund right under it.
- The Nova Frontier game is not available through Spark yet, so no
  enforcement or refund claim can be based on access to it.

## Repeat violations

Repeated violations, even small ones, can lead to stronger enforcement.
Creating a new account, using someone else's account, or using someone else's
keys to get around a restriction or termination is itself a violation.

## Changes to this policy

Ferrum may update this policy as Spark Terminal grows. The version in the repo
is the current product policy unless Jakob announces a newer one.

---

Questions or appeals: contact Ferrum Support. Alex drafts, Jakob decides.
