import argparse
import json
from datetime import timedelta
from pathlib import Path

from app import create_app
from app.constants import (
    APPLICATION_STATUS,
    DEFAULT_NOTIFICATION_PREFERENCES,
    DEFICIENCY_STATUS,
    NOTIFICATION_TYPE,
    RISK_LEVEL,
    ROLES,
)
from app.extensions import db
from app.models import (
    AlertRule,
    Application,
    ApplicationStatusHistory,
    ChecklistRule,
    Deficiency,
    Institution,
    Notification,
    User,
)
from app.utils.audit import record_audit
from app.utils.time import utcnow

FAKE_COLLEGES = [
    ("Northridge Institute of Technology", "Karnataka", "Bengaluru", "Kavya Menon"),
    ("Deccan Crest Engineering College", "Telangana", "Hyderabad", "Raghavendra Rao"),
    ("Sagarmatha Polytechnic & Science", "Maharashtra", "Pune", "Sneha Kulkarni"),
    ("Vindhya Valley School of Architecture", "Madhya Pradesh", "Bhopal", "Anirudh Tiwari"),
    ("Kaveri Basin Institute of Engineering", "Tamil Nadu", "Coimbatore", "Deepika Subramanian"),
    ("Sahyadri Ridge College of Pharmacy", "Kerala", "Kochi", "Nikhil Thomas"),
    ("Aravalli Frontier Technical Campus", "Rajasthan", "Jaipur", "Priyanka Rathore"),
    ("Narmada Crest Polytechnic", "Gujarat", "Vadodara", "Harshil Patel"),
    ("Gomti Technical & Management Academy", "Uttar Pradesh", "Lucknow", "Shalini Srivastava"),
    ("Sutlej Valley Institute of Design", "Punjab", "Ludhiana", "Gurpreet Singh"),
    ("Brahmaputra School of Engineering", "Assam", "Guwahati", "Bikash Das"),
    ("Chotanagpur Mineral & Tech Institute", "Jharkhand", "Ranchi", "Ritu Kumari"),
    ("Konkan Maritime Polytechnic", "Goa", "Panaji", "Sandeep Naik"),
    ("Mahanadi College of Applied Sciences", "Odisha", "Bhubaneswar", "Ipsita Mohanty"),
    ("Shivalik Foothills Engineering", "Uttarakhand", "Dehradun", "Vivek Joshi"),
    ("Coromandel Institute of Computing", "Andhra Pradesh", "Visakhapatnam", "Sravani Reddy"),
    ("Indraprastha Urban Planning College", "Delhi", "New Delhi", "Tanya Malhotra"),
    ("Hooghly Riverside Polytechnic", "West Bengal", "Kolkata", "Arnab Chatterjee"),
    ("Satpura Institute of Robotics", "Chhattisgarh", "Raipur", "Prashant Verma"),
    ("Kurukshetra Technical University Campus", "Haryana", "Karnal", "Neha Hooda"),
    ("Kosi Valley Engineering Academy", "Bihar", "Patna", "Rajeev Ranjan"),
    ("Beas Ridge School of Management", "Himachal Pradesh", "Shimla", "Aarti Sharma"),
    ("Tungabhadra Institute of Biotechnology", "Karnataka", "Mysuru", "Chetan Gowda"),
    ("Tapi Industrial Polytechnic", "Gujarat", "Surat", "Mitali Desai"),
    ("Nilgiri Crest School of Architecture", "Tamil Nadu", "Madurai", "Karthik Sundaram"),
]

STATUS_CYCLE = [
    APPLICATION_STATUS.UNDER_REVIEW,
    APPLICATION_STATUS.QUERY_RAISED,
    APPLICATION_STATUS.APPROVED,
    APPLICATION_STATUS.AI_VALIDATION,
    APPLICATION_STATUS.SUBMITTED,
    APPLICATION_STATUS.DRAFT,
    APPLICATION_STATUS.REJECTED,
]

RISK_CYCLE = [RISK_LEVEL.LOW, RISK_LEVEL.MEDIUM, RISK_LEVEL.HIGH]

DEFICIENCY_TEMPLATES = [
    ("Updated Fire NOC annexure missing block B seal", "Fire Safety Certificate"),
    ("Faculty cadre ratio verification needed for CSE", "Faculty List"),
    ("Lab equipment invoice date precedes trust registration", "Financial Statement"),
    ("Land conversion order scan unreadable on page 2", "Land Ownership Proof"),
    ("Sanctioned building plan missing municipal counter-signature", "Building Plan Approval"),
    ("Notarized affidavit missing deponent stamp", "Affidavit"),
]


def run_seed(reset: bool = False):
    if reset:
        db.drop_all()
        db.create_all()

    if User.query.first() is not None:
        print("Database already seeded. Run with --reset to rebuild.")
        return

    now = utcnow()
    rules_file = Path(__file__).resolve().parent / "rules" / "document_rules.json"
    rules_data = json.loads(rules_file.read_text(encoding="utf-8"))
    app_types = rules_data.get("application_types", ["Extension of Approval"])
    doc_rules = rules_data.get("documents", [])

    # 1. Seed Checklist Rules
    for idx, app_type in enumerate(app_types):
        for doc in doc_rules:
            db.session.add(
                ChecklistRule(
                    id=f"chk-{idx + 1:02d}-{doc['document_type'][:4].lower()}-{len(doc['document_type'])}",
                    application_type=app_type,
                    document_type=doc["document_type"],
                    is_required=doc.get("is_required", True),
                    required_fields=doc.get("required_fields", []),
                    validity_days=doc.get("validity_days"),
                    is_active=True,
                )
            )

    # 2. Seed Admin & Reviewer Users
    admins = []
    for idx, (uid, email, name, phone) in enumerate(
        [
            ("usr-adm-01", "admin@demo.in", "Meera Iyer", "+91 98102 77889"),
            ("usr-adm-02", "admin2@demo.in", "Siddharth Kulkarni", "+91 98102 77890"),
        ]
    ):
        u = User(
            id=uid,
            email=email,
            name=name,
            phone=phone,
            role=ROLES.ADMIN,
            state="Delhi",
            is_active=True,
            notification_preferences=dict(DEFAULT_NOTIFICATION_PREFERENCES),
            last_login=now - timedelta(hours=idx + 2),
        )
        u.set_password("demo123")
        db.session.add(u)
        admins.append(u)

    reviewers = []
    for idx, (uid, email, name, phone) in enumerate(
        [
            ("usr-rev-01", "reviewer@demo.in", "Arjun Bhatia", "+91 98110 44556"),
            ("usr-rev-02", "reviewer2@demo.in", "Nandini Rao", "+91 98110 44557"),
            ("usr-rev-03", "reviewer3@demo.in", "Vikramaditya Sen", "+91 98110 44558"),
        ]
    ):
        u = User(
            id=uid,
            email=email,
            name=name,
            phone=phone,
            role=ROLES.REVIEWER,
            state="Delhi",
            is_active=True,
            notification_preferences=dict(DEFAULT_NOTIFICATION_PREFERENCES),
            last_login=now - timedelta(hours=idx + 1),
        )
        u.set_password("demo123")
        db.session.add(u)
        reviewers.append(u)

    # 3. Seed 25 Fake Colleges & College Users
    institutions = []
    college_users = []
    for idx, (name, state, city, contact) in enumerate(FAKE_COLLEGES, start=1):
        email = "college@demo.in" if idx == 1 else f"college{idx}@demo.in"
        inst = Institution(
            id=f"inst-{idx:03d}",
            name=name,
            code=f"CD-INST-{202600 + idx}",
            state=state,
            city=city,
            contact_person=contact,
            contact_email=email,
            contact_phone=f"+91 98450 {11220 + idx:05d}",
            risk_level=RISK_CYCLE[idx % len(RISK_CYCLE)],
        )
        db.session.add(inst)
        institutions.append(inst)

        cu = User(
            id=f"usr-col-{idx:02d}",
            email=email,
            name=contact,
            phone=inst.contact_phone,
            role=ROLES.COLLEGE,
            institution_id=inst.id,
            state=state,
            is_active=True,
            notification_preferences=dict(DEFAULT_NOTIFICATION_PREFERENCES),
            last_login=now - timedelta(hours=idx),
        )
        cu.set_password("demo123")
        db.session.add(cu)
        college_users.append(cu)

    db.session.flush()

    # 4. Seed 40 Applications across the 25 colleges
    # Ensure canonical demo IDs APP-2026-0042, 0045, 0038, 0047, 0049, 0051 exist inside the 40 apps
    special_ids = {
        1: ("APP-2026-0042", 0, APPLICATION_STATUS.UNDER_REVIEW, RISK_LEVEL.MEDIUM, "B.Tech Intake Revision"),
        2: ("APP-2026-0045", 0, APPLICATION_STATUS.QUERY_RAISED, RISK_LEVEL.HIGH, "New M.Tech AI Programme"),
        3: ("APP-2026-0038", 0, APPLICATION_STATUS.APPROVED, RISK_LEVEL.LOW, "Annual Extension of Approval"),
        4: ("APP-2026-0047", 1, APPLICATION_STATUS.AI_VALIDATION, RISK_LEVEL.LOW, "Extension of Approval"),
        5: ("APP-2026-0049", 2, APPLICATION_STATUS.SUBMITTED, RISK_LEVEL.HIGH, "Diploma Course Addition"),
        6: ("APP-2026-0051", 3, APPLICATION_STATUS.UNDER_REVIEW, RISK_LEVEL.MEDIUM, "Intake Restoration"),
    }

    applications = []
    for i in range(1, 41):
        if i in special_ids:
            app_id, col_idx, status, risk, app_type = special_ids[i]
        else:
            app_id = f"APP-2026-{i - 6:04d}"
            col_idx = (i - 1) % len(institutions)
            status = STATUS_CYCLE[i % len(STATUS_CYCLE)]
            risk = RISK_CYCLE[i % len(RISK_CYCLE)]
            app_type = app_types[i % len(app_types)]

        inst = institutions[col_idx]
        col_user = college_users[col_idx]
        rev = reviewers[i % len(reviewers)] if status != APPLICATION_STATUS.DRAFT else None
        submitted_at = None if status == APPLICATION_STATUS.DRAFT else now - timedelta(days=(i % 18) + 1)
        deadline_at = now + timedelta(days=((i % 20) - 3))

        app_rec = Application(
            id=app_id,
            institution_id=inst.id,
            college_user_id=col_user.id,
            reviewer_id=rev.id if rev else None,
            type=app_type,
            academic_year="2026-27",
            status=status,
            risk=risk,
            ai_score=None if status == APPLICATION_STATUS.DRAFT else round(72.0 + (i % 25), 1),
            rejection_reason="Incomplete statutory compliance after final review window."
            if status == APPLICATION_STATUS.REJECTED
            else None,
            submitted_at=submitted_at,
            deadline_at=deadline_at,
        )
        db.session.add(app_rec)
        applications.append(app_rec)

        db.session.add(
            ApplicationStatusHistory(
                application_id=app_id,
                from_status=None,
                to_status=APPLICATION_STATUS.DRAFT,
                changed_by_id=col_user.id,
                reason="Application created",
                created_at=now - timedelta(days=(i % 20) + 2),
            )
        )
        if status != APPLICATION_STATUS.DRAFT:
            db.session.add(
                ApplicationStatusHistory(
                    application_id=app_id,
                    from_status=APPLICATION_STATUS.DRAFT,
                    to_status=status,
                    changed_by_id=rev.id if rev else col_user.id,
                    reason=f"Transitioned to {status}",
                    created_at=submitted_at or now,
                )
            )

    db.session.flush()

    # 5. Seed 60 Deficiencies across active applications
    active_apps = [a for a in applications if a.status not in (APPLICATION_STATUS.DRAFT, APPLICATION_STATUS.APPROVED)]
    def_statuses = [
        DEFICIENCY_STATUS.OPEN,
        DEFICIENCY_STATUS.FIX_SUBMITTED,
        DEFICIENCY_STATUS.OVERDUE,
        DEFICIENCY_STATUS.CLOSED,
    ]
    deficiencies = []
    for d in range(1, 61):
        app_rec = active_apps[(d - 1) % len(active_apps)]
        tpl_title, doc_name = DEFICIENCY_TEMPLATES[(d - 1) % len(DEFICIENCY_TEMPLATES)]
        d_status = def_statuses[(d - 1) % len(def_statuses)]
        if d_status == DEFICIENCY_STATUS.OVERDUE:
            due_date = now - timedelta(days=(d % 5) + 1)
        elif d_status == DEFICIENCY_STATUS.CLOSED:
            due_date = now + timedelta(days=10)
        else:
            due_date = now + timedelta(days=(d % 14) + 1)

        def_id = f"DEF-2026-{100 + d}"
        def_rec = Deficiency(
            id=def_id,
            application_id=app_rec.id,
            raised_by_id=reviewers[d % len(reviewers)].id,
            title=f"{tpl_title} (#{d})",
            document_name=doc_name,
            status=d_status,
            due_date=due_date,
            remarks="Verify seal, registration details, and valid expiry date on uploaded PDF.",
            closed_at=now - timedelta(days=1) if d_status == DEFICIENCY_STATUS.CLOSED else None,
        )
        db.session.add(def_rec)
        deficiencies.append(def_rec)

    # 6. Seed Alert Rules
    alert_rules = [
        AlertRule(
            id="rule-7day-warn",
            name="7-Day Deficiency Deadline Warning",
            trigger_type="deadline_upcoming",
            days_before_due=7,
            channels=["in_app", "email"],
            target_role=ROLES.COLLEGE,
            is_active=True,
            created_by_id=admins[0].id,
        ),
        AlertRule(
            id="rule-2day-urgent",
            name="2-Day Urgent SLA Reminder",
            trigger_type="deadline_upcoming",
            days_before_due=2,
            channels=["in_app", "email"],
            target_role=ROLES.COLLEGE,
            is_active=True,
            created_by_id=admins[0].id,
        ),
        AlertRule(
            id="rule-overdue-esc",
            name="Overdue Deficiency Escalation",
            trigger_type="overdue",
            days_before_due=0,
            channels=["in_app"],
            target_role=ROLES.ADMIN,
            is_active=True,
            created_by_id=admins[0].id,
        ),
    ]
    for rule in alert_rules:
        db.session.add(rule)

    # 7. Seed Notifications for Demo Accounts
    sample_notifications = [
        (
            "ntf-001",
            college_users[0].id,
            NOTIFICATION_TYPE.DEADLINE,
            "Fire Safety Certificate fix due soon",
            "Deficiency DEF-2026-101 on APP-2026-0042 requires municipal fire officer seal.",
            False,
            "deficiency",
            "APP-2026-0042",
            "DEF-2026-101",
        ),
        (
            "ntf-002",
            college_users[0].id,
            NOTIFICATION_TYPE.QUERY,
            "Reviewer raised a query on APP-2026-0045",
            "Arjun Bhatia requested clarification on M.Tech AI lab equipment invoice dates.",
            False,
            "application",
            "APP-2026-0045",
            None,
        ),
        (
            "ntf-003",
            college_users[0].id,
            NOTIFICATION_TYPE.STATUS,
            "APP-2026-0042 moved to Under Review",
            "Automated completeness checks finished and file was assigned for review.",
            False,
            "application",
            "APP-2026-0042",
            None,
        ),
        (
            "ntf-004",
            college_users[0].id,
            NOTIFICATION_TYPE.SYSTEM,
            "Academic Cycle 2026-27 filing guidelines updated",
            "Checklists now accept digitally signed municipal fire NOCs with QR verification.",
            True,
            "application",
            "APP-2026-0042",
            None,
        ),
        (
            "ntf-005",
            reviewers[0].id,
            NOTIFICATION_TYPE.DEADLINE,
            "High-priority review SLA approaching for APP-2026-0049",
            "Sagarmatha Polytechnic & Science has an approaching review SLA.",
            False,
            "application",
            "APP-2026-0049",
            None,
        ),
        (
            "ntf-006",
            reviewers[0].id,
            NOTIFICATION_TYPE.STATUS,
            "New file assigned: APP-2026-0047",
            "Deccan Crest Engineering College entered your review queue.",
            False,
            "application",
            "APP-2026-0047",
            None,
        ),
        (
            "ntf-007",
            admins[0].id,
            NOTIFICATION_TYPE.DEADLINE,
            "Institutions crossed overdue SLA threshold",
            "Automated compliance monitor flagged overdue deficiencies across multiple states.",
            False,
            "application",
            "APP-2026-0045",
            None,
        ),
        (
            "ntf-008",
            admins[0].id,
            NOTIFICATION_TYPE.SYSTEM,
            "Seed dataset initialized",
            "Demo compliance workspace loaded with 25 institutions and 40 applications.",
            True,
            "application",
            "APP-2026-0042",
            None,
        ),
    ]
    for idx, (nid, uid, ntype, title, msg, read, ttype, app_id, def_id) in enumerate(sample_notifications):
        db.session.add(
            Notification(
                id=nid,
                user_id=uid,
                type=ntype,
                title=title,
                message=msg,
                is_read=read,
                target_type=ttype,
                application_id=app_id,
                deficiency_id=def_id,
                created_at=now - timedelta(hours=idx + 1),
            )
        )

    record_audit(
        user_id=admins[0].id,
        user_role=ROLES.ADMIN,
        action="seed.initialized",
        target_type="system",
        target_id="seed",
        before_state=None,
        after_state={
            "institutions": len(institutions),
            "applications": len(applications),
            "deficiencies": len(deficiencies),
        },
    )

    db.session.commit()
    print(
        f"Seeded {len(institutions)} institutions, {User.query.count()} users, "
        f"{len(applications)} applications, {len(deficiencies)} deficiencies."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed ComplyDesk demo database")
    parser.add_argument("--reset", action="store_true", help="Drop and recreate all tables before seeding")
    args = parser.parse_args()

    flask_app = create_app()
    with flask_app.app_context():
        run_seed(reset=args.reset)
