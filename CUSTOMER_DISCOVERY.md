# AUVRON customer discovery plan

**Status:** Plan prepared; interviews and customer validation are not yet established.  
**Goal:** Determine whether ADAS teams have a painful, repeatable regression-testing problem that AUVRON can solve.

## 1. Product hypothesis

AUVRON may become a lightweight regression-testing workflow for ADAS software teams. Engineers would define repeatable traffic scenarios, run their software against those scenarios through an existing simulator, compare behaviour across software versions, and inspect structured failure reports.

This is a hypothesis, not the current product. The current AUVRON Autonomy Lab is a 2D synthetic demo with scripted actors and a rule-based lane-selection controller. It does not currently connect to customer stacks or higher-fidelity simulators.

## 2. Who to interview

Prioritise people who personally create, execute or debug ADAS tests.

| Segment | Roles to approach | Discovery goal |
|---|---|---|
| ADAS / autonomy startups | CTO, autonomy lead, simulation engineer, validation engineer | Find urgent pain and short-cycle pilot candidates |
| Tier-1 suppliers / automotive engineering teams | ADAS validation lead, SiL/HiL test engineer, software test architect | Understand real testing workflow, budgets and procurement |
| Research institutes / university labs | Intelligent-vehicle researcher, lab lead, PhD researcher | Test usability and technical workflow; not assumed to be paying customers |

Potential organisations to research for introductions include ARAI / TechNovuus, Indian ADAS and autonomy startups, and automotive engineering suppliers such as KPIT and Tata Elxsi. These are prospect hypotheses only; none is a confirmed AUVRON customer or partner.

## 3. Interview target

Complete 15 conversations over 2–3 weeks:

- 5 startup / small-team engineering conversations.
- 5 Tier-1 / automotive engineering conversations.
- 5 research-lab conversations.

Aim for at least 10 conversations with people who have personally worked on ADAS test execution in the last 12 months.

## 4. Interview questions

Ask about recent behaviour and existing workflows. Do not lead with a sales pitch.

1. Tell me about the last time an ADAS software change caused a behaviour you had to investigate.
2. How did your team reproduce the problem?
3. Which simulator, test framework, scripts, or track setup did you use?
4. How do you define a scenario and decide whether the software passed or failed?
5. Which scenarios are difficult, expensive, or unreliable to repeat?
6. How do you compare results between two software builds?
7. What evidence do you save when a test fails, and who needs to review it?
8. How much engineering time does this workflow consume in a typical week or release cycle?
9. What happens if the failure is missed before track testing or release?
10. Who chooses and pays for tools used in this workflow?
11. Have you tried to solve this problem already? What did you use, and why was it insufficient?
12. Could we examine one anonymised test case or scenario specification together?

Only after understanding the workflow, show the current AUVRON prototype and ask what would need to change for it to be useful. Do not ask only "Would you use this?"

## 5. Outreach message

Hi [Name],

I'm building AUVRON, an early software project exploring repeatable testing workflows for ADAS behaviour in Indian traffic scenarios. I have a small 2D simulation prototype, but it is not a production ADAS system.

I'm speaking with engineers who work on ADAS validation to understand how they create scenarios, reproduce failures and compare behaviour across software versions. I'm not asking you to buy anything; I'd value 15–20 minutes to understand your current workflow.

Would you be open to a short conversation?

Regards,  
Prince  
AUVRON

## 6. Record evidence after every interview

For each conversation, record:

- Date and organisation.
- Interviewee role and proximity to the workflow.
- The most recent concrete example of the problem.
- Existing tools and workaround.
- Frequency and cost / time impact.
- Why current tools are insufficient, if they are.
- Who owns the budget.
- Whether the person offered a sample scenario, follow-up, introduction or pilot.
- Exact next step and date.

Do not record confidential vehicle, customer or proprietary data without permission. Use anonymised examples where necessary.

## 7. Decision gates

Treat these as internal decision thresholds, not YC traction claims.

**Continue with this product wedge if:**
- At least 7 of 15 interviewees independently describe a similar, recurring workflow problem.
- At least 5 can provide a concrete recent example and explain the cost or consequence.
- At least 3 agree to test a prototype against a scenario they choose.
- At least 2 identify a plausible budget owner or procurement path.

**Narrow or change the wedge if:**
- Most interviewees already solve the problem adequately with existing tools.
- The pain is infrequent or not costly.
- Users like the demo but will not provide a real scenario, test case or follow-up.
- The proposed buyer cannot justify spending money on the workflow.

A compliment, LinkedIn connection, event attendance or an informal "interesting idea" is not customer validation.

## 8. First pilot — proposed scope, not yet promised

If two design partners confirm the same pain, propose a tightly scoped pilot:

1. Select one ADAS function and one failure mode.
2. Agree one anonymised, measurable scenario with the partner.
3. Execute the same scenario repeatedly with a fixed configuration.
4. Record the software version, scenario configuration, result and failure evidence.
5. Compare two software versions and report any behaviour change.
6. Ask the partner whether the report changes a real engineering decision and whether they would pay to continue.

Do not call a pilot successful merely because the demo runs. It must use a partner-selected problem and lead to repeated use or a real engineering decision.

## 9. Traction scoreboard

Current verified evidence:
- Public GitHub prototype.
- Four scripted 2D synthetic scenarios.
- Eight automated planner / simulation tests passing.
- Chromium browser smoke test passing in GitHub Actions.
- No established interviews, users, design partners, pilots, revenue or paid customers.

Track future evidence separately:

| Metric | What counts |
|---|---|
| Customer discovery | Completed interviews with role and notes |
| Pain validation | Repeated, independently reported problem with recent examples |
| Design partners | Named teams that agree to test a defined workflow |
| Pilot usage | Partner-run tests using partner-selected scenarios |
| Product engagement | Repeat weekly test runs by external engineers |
| Technical value | Reproducibility, failure detection, time saved, regression found |
| Commercial traction | Paid pilot, purchase order, contract or recurring payment |

Do not convert repository stars, test counts, demo views or interview totals into revenue or product-market fit.

## 10. Near-term engineering only after discovery

If interviews support the hypothesis, prioritise:

1. Deterministic scenario definitions and repeatable seeds.
2. Integration with one established simulator rather than building a competing high-fidelity engine.
3. A runner that can execute one customer-selected test case.
4. Build-to-build comparison and a clear regression report.
5. Evidence export and later CI integration.

Avoid building perception AI, a full vehicle, or a large simulator before proving which first workflow a customer will adopt.
