# Juice Shop Security Testing Suite (Playwright)

A hand-written [Playwright](https://playwright.dev/) suite that tests the
[OWASP Juice Shop](https://owasp.org/www-project-juice-shop/) against four OWASP
Top 10:2025 categories, and compares those targeted tests with an automated DAST
scanner (OWASP ZAP) to show where a generic scanner falls short.

Repo: `github.com/Mathush157/juiceshop-playwright`

---

## Why this project

I come from a QA / quality-engineering background, so I wanted to answer two
questions:

1. **How is security testing actually done?** The logic behind it: crafting an
   API request, validating the response, and when to test through the UI versus
   the API directly.
2. **How do you automate it in Playwright?**

Scoping and learning were done with AI assistance (I used Claude as a tutor to
decide where to start and to check my understanding). Every test here was built,
typed and understood by me.

---

## Part 1 — Five targeted tests (manual first, then automated)

For each flaw I first reproduced it by hand against a local Juice Shop, then
wrote a Playwright test for it. Each test asserts the **secure** behaviour; Juice
Shop is deliberately insecure, so the assertion fails, and `test.fail()` marks it
as a documented, known flaw (a passing `test.fail()` means "flaw still present,
as expected"). If one ever turns red, the flaw has been fixed, a regression
alarm.

| # | Test | OWASP Top 10 | Fixture | What it proves |
|---|------|--------------|---------|----------------|
| 1 | IDOR (basket access) | A01 Broken Access Control | `request` | Ask for another user's basket with my own token; server hands it over (expected 401, got 200). |
| 2 | SQL injection login bypass | A05 Injection | `request` | A crafted email rewrites the login query so it always matches (expected 401, got 200 + admin token). |
| 3 | Error handling / information disclosure | A02 Security Misconfiguration | `request` | A malformed input returns a stack trace and framework version. |
| 4 | DOM XSS via search | A05 Injection (XSS) | `page` | The search term is rendered as live HTML, so an injected iframe runs. |
| 5 | No rate limiting / account lockout | A07 Authentication Failures | `request` | Repeated failed logins are never throttled (expected 429, stays 401). |

Category numbers follow the **OWASP Top 10:2025** edition. The five tests cover
**four** distinct categories, because SQL injection and DOM XSS both fall under
A05 Injection.

**Fixtures:** `request` drives the server directly over HTTP (no browser);
`page` drives a real browser. Four of the five are server rules, so they use
`request`; only DOM XSS needs the browser rendering the result.

**Why these five.** They are high-impact starting points that span four
OWASP Top 10 categories (including the top two of 2025, A01 Broken Access Control
and A02 Security Misconfiguration) and both testing styles (API and UI). This is a
deliberate, defensible scope, not a claim that these are the only or the worst
flaws; testing all of Juice Shop's categories would be out of scope for the
timeline.

(Secondary note under A07: the admin account also uses a weak password,
`admin123`.)

---

## Part 2 — How does an automated scanner compare? (OWASP ZAP)

**OWASP ZAP** is a free, open-source **DAST** tool (Dynamic Application Security
Testing): it tests a running app from the outside, with no view of the source.

- **Passive scan**: only *reads* the traffic it has already seen and matches it
  against signatures (missing headers, info leaks). It never attacks.
- **Active scan**: *sends crafted attack payloads* into each input it found and
  watches the responses. This is the one that can find injection.

I ran ZAP three times against local Juice Shop, as a progression:

| Run | What it is | Alerts (High / Med / Low / Info) | Any of my 5 flaws? |
|-----|-----------|----------------------------------|--------------------|
| 1. Passive baseline | reads traffic only, never attacks | 0 / 3 / 1 / 0 | **None** |
| 2. Automated active (no API) | spider + attack, but the crawler never reached the `/rest` API | 0 / 4 / 1 / 1 | **None** |
| 3. Active, API-seeded | browsed the app through ZAP's proxy to seed the `/rest` API and my login, then attacked it | 1 / 6 / 5 / 7 | **SQL Injection only** |

The spider could not find the `/rest` API on its own because Juice Shop builds
those calls in JavaScript. Only after I manually browsed through ZAP's proxy
(register, log in, add to basket, search) did ZAP learn the API and my session.
Even then, of my five flaws it flagged exactly **one: SQL Injection**. Every
other alert was generic header/config noise (CSP, CORS, clickjacking, and so on).

---

## The key idea: the oracle

An **oracle** is the ground truth for what the *correct* (secure) response
should be for a given request. My tests carry one: `expect(res.status()).toBe(401)`
says "the secure answer here is 401." A generic scanner has no oracle for an
app's business logic, so when it asks for another user's basket and gets `200 OK`,
that looks like a normal success; it has no way to know that basket is not mine.

This is the whole result of the comparison:

- Scanners are strong on **breadth**: headers, config, known injection patterns,
  found fast and automatically.
- Hand-written tests are strong on **depth**: flaws that are only wrong *in the
  context of the app's rules* (IDOR, authorisation, rate limiting), which need a
  human-supplied oracle.

They are complementary, not competing.

---

## Future direction: curating a generic scanner with an LLM

Automation scanners are generic: wide but shallow. Since ZAP is open source and
exposes its traffic through an API, a natural next step is to add an **LLM layer**
on top of ZAP that reads its captured request/response exchanges and applies
app-specific reasoning (the oracle) to:

1. surface the logic flaws ZAP misses (e.g. judge that a 200 on another user's
   basket is a violation), and
2. trim ZAP's generic alerts down to what actually matters for this app.

The honest limit: an LLM given only an exchange tends to need context to reason
well, and tends toward high recall but low precision (many false alarms).
Measuring that against the five known oracles in this repo is the experiment.
(Marked as future work; not yet built.)

---

## Running the suite

```bash
npm install
npx playwright test        # Chromium only
```

Juice Shop must be running locally (`docker run -d -p 3000:3000 bkimminich/juice-shop`).
CI runs the full suite on every push via GitHub Actions, with Juice Shop started
as a service container.
