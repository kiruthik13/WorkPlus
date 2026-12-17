# WorkPulse — Synthetic Development & Acceptance Test Users (20 Accounts)

All 20 accounts below are **synthetic development accounts** seeded in [seed.sql](file:///c:/Users/Kathik/Downloads/WorkPulse/supabase/seed.sql) and provisioned in Supabase Auth (`tfusbdsbuymzbbintpsk`).

> **Default Password & Work ID Rule:** Every legacy seeded user above uses their `Employee Code` (for example, `WP-001` for Arjun Kumar, `WP-101` for Ajay Menon) as their initial development password. Newly provisioned employees use an **8-digit numeric Work ID (Bio ID)** (`^[0-9]{8}$`, e.g., `20260991`, `00123456`) which also serves as their initial development password until changed voluntarily via **Profile → Change Password**.

## 1. Executive & Management

| # | Employee Code (Default Password) | Name | Email | Role | Title | Reports To |
| :- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `WP-001` | Arjun Kumar | `arjunkumar.wp2601@gmail.com` | `cto` | Chief Technology Officer | — |
| 2 | `20260665` | Kiruthik Bairavan | `kiruthikbairavan13@gmail.com` | `cto` | Chief Technology Officer | — |
| 3 | `WP-002` | Karthik Raj | `karthikraj.wp2602@gmail.com` | `manager` | VP of Core Engineering | Arjun Kumar (`WP-001`) |
| 4 | `WP-003` | Priya Sharma | `priyasharma.wp2603@gmail.com` | `manager` | Director of Product & AI | Arjun Kumar (`WP-001`) |
| 5 | `WP-004` | Rahul Verma | `rahulverma.wp2604@gmail.com` | `manager` | Director of Quality & Cloud | Arjun Kumar (`WP-001`) |

## 2. Team Leads (6 Teams)

| # | Employee Code (Default Password) | Name | Email | Role | Team Led | Reports To |
| :- | :--- | :--- | :--- | :--- | :--- | :--- |
| 5 | `WP-011` | Divya Krishnan | `divyakrishnan.wp2605@gmail.com` | `team_lead` | Backend Engineering (`BE`) | Karthik Raj (`WP-002`) |
| 6 | `WP-012` | Sanjay Prakash | `sanjayprakash.wp2606@gmail.com` | `team_lead` | Frontend Engineering (`FE`) | Karthik Raj (`WP-002`) |
| 7 | `WP-013` | Naveen Kumar | `naveenkumar.wp2607@gmail.com` | `team_lead` | Mobile Development (`MOB`) | Priya Sharma (`WP-003`) |
| 8 | `WP-014` | Ananya Singh | `ananyasingh.wp2608@gmail.com` | `team_lead` | AI and Machine Learning (`AI`) | Priya Sharma (`WP-003`) |
| 9 | `WP-015` | Vishnu Prasad | `vishnuprasad.wp2609@gmail.com` | `team_lead` | Quality Assurance (`QA`) | Rahul Verma (`WP-004`) |
| 10 | `WP-016` | Meena Ramesh | `meenaramesh.wp2610@gmail.com` | `team_lead` | DevOps and Infrastructure (`OPS`) | Rahul Verma (`WP-004`) |

## 3. Team Members

| # | Employee Code (Default Password) | Name | Email | Role | Title | Team | Reports To |
| :- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 11 | `WP-101` | Ajay Menon | `ajaymenon.wp2611@gmail.com` | `member` | Senior Backend Engineer | Backend (`BE`) | Divya Krishnan (`WP-011`) |
| 12 | `WP-102` | Harini Suresh | `harinisuresh.wp2612@gmail.com` | `member` | Backend Engineer | Backend (`BE`) | Divya Krishnan (`WP-011`) |
| 13 | `WP-103` | Vignesh Babu | `vigneshbabu.wp2613@gmail.com` | `member` | Frontend Engineer | Frontend (`FE`) | Sanjay Prakash (`WP-012`) |
| 14 | `WP-104` | Sneha Patel | `snehapatel.wp2614@gmail.com` | `member` | Mobile Engineer | Mobile (`MOB`) | Naveen Kumar (`WP-013`) |
| 15 | `WP-105` | Ashwin Kumar | `ashwinkumar.wp2615@gmail.com` | `member` | Frontend Engineer | Frontend (`FE`) | Sanjay Prakash (`WP-012`) |
| 16 | `WP-106` | Keerthana Ravi | `keerthanaravi.wp2616@gmail.com` | `member` | Mobile Engineer | Mobile (`MOB`) | Naveen Kumar (`WP-013`) |
| 17 | `WP-107` | Pranav Reddy | `pranavreddy.wp2617@gmail.com` | `member` | AI/ML Engineer | AI/ML (`AI`) | Ananya Singh (`WP-014`) |
| 18 | `WP-108` | Nandhini Mohan | `nandhinimohan.wp2618@gmail.com` | `member` | AI/ML Engineer | AI/ML (`AI`) | Ananya Singh (`WP-014`) |
| 19 | `WP-109` | Sathish Kumar | `sathishkumar.wp2619@gmail.com` | `member` | QA Automation Engineer | QA (`QA`) | Vishnu Prasad (`WP-015`) |
| 20 | `WP-110` | Swetha Narayanan | `swethanarayanan.wp2620@gmail.com` | `member` | DevOps Engineer | DevOps (`OPS`) | Meena Ramesh (`WP-016`) |

## 4. Recommended Quick-Test Pairings
- **4-Role Delegation Flow:** `arjunkumar.wp2601@gmail.com` (`WP-001`) → `karthikraj.wp2602@gmail.com` (`WP-002`) → `divyakrishnan.wp2605@gmail.com` (`WP-011`) → `ajaymenon.wp2611@gmail.com` (`WP-101`).
- **Cross-Team Isolation Check:** Compare `ajaymenon.wp2611@gmail.com` (`WP-101`, Team A `BE`) against `vigneshbabu.wp2613@gmail.com` (`WP-103`, Team B `FE`).
