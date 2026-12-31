from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    CondPageBreak,
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    KeepTogether,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "output" / "pdf"
OUTPUT_PATH = OUTPUT_DIR / "Rian_Oscar_CV_Draft.pdf"


def clean(text):
    return text.replace("&", "&amp;")


def bullet(text, styles):
    return Paragraph(f"- {clean(text)}", styles["Bullet"])


def section(title, styles, min_space=0):
    return [
        # Move the heading to the next page when its first entry would not fit below it.
        CondPageBreak(min_space),
        Spacer(1, 5),
        Paragraph(clean(title.upper()), styles["Section"]),
        Spacer(1, 3),
    ]


def role(company, title, dates, bullets, styles):
    items = [
        Paragraph(
            f"<b>{clean(company)}</b> - {clean(title)} "
            f'<font color="#555555">| <i>{clean(dates)}</i></font>',
            styles["RoleTitle"],
        ),
        Spacer(1, 1.5),
    ]
    items.extend(bullet(item, styles) for item in bullets)
    items.append(Spacer(1, 4))
    return KeepTogether(items)


def project(name, role_name, summary, bullets, stack, styles):
    items = [
        Paragraph(f"<b>{clean(name)}</b> - {clean(role_name)}", styles["RoleTitle"]),
        Paragraph(clean(summary), styles["Body"]),
        Spacer(1, 1.5),
    ]
    items.extend(bullet(item, styles) for item in bullets)
    items.append(Paragraph(f"<b>Stack:</b> {clean(stack)}", styles["Meta"]))
    items.append(Spacer(1, 4))
    return KeepTogether(items)


def build_styles():
    base = getSampleStyleSheet()
    styles = {}
    styles["Name"] = ParagraphStyle(
        "Name",
        parent=base["Normal"],
        fontName="Helvetica-Bold",
        fontSize=19,
        leading=22,
        textColor=colors.HexColor("#111111"),
        spaceAfter=2,
    )
    styles["Title"] = ParagraphStyle(
        "Title",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=10.5,
        leading=13,
        textColor=colors.HexColor("#222222"),
        spaceAfter=4,
    )
    styles["Contact"] = ParagraphStyle(
        "Contact",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=8.6,
        leading=11,
        textColor=colors.HexColor("#333333"),
        spaceAfter=7,
    )
    styles["Section"] = ParagraphStyle(
        "Section",
        parent=base["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8.8,
        leading=11,
        textColor=colors.HexColor("#111111"),
        borderColor=colors.HexColor("#BBBBBB"),
        borderWidth=0.45,
        borderPadding=(0, 0, 2, 0),
        spaceBefore=2,
    )
    styles["Body"] = ParagraphStyle(
        "Body",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=8.9,
        leading=11.4,
        textColor=colors.HexColor("#222222"),
        alignment=TA_LEFT,
        spaceAfter=2,
    )
    styles["Bullet"] = ParagraphStyle(
        "Bullet",
        parent=styles["Body"],
        leftIndent=7,
        firstLineIndent=-7,
        spaceAfter=1.5,
    )
    styles["RoleTitle"] = ParagraphStyle(
        "RoleTitle",
        parent=styles["Body"],
        fontName="Helvetica",
        fontSize=9.1,
        leading=11.7,
        spaceAfter=0.5,
    )
    styles["Dates"] = ParagraphStyle(
        "Dates",
        parent=styles["Body"],
        fontName="Helvetica-Oblique",
        fontSize=8.4,
        leading=10.5,
        textColor=colors.HexColor("#555555"),
        spaceAfter=1,
    )
    styles["Meta"] = ParagraphStyle(
        "Meta",
        parent=styles["Body"],
        fontSize=8.3,
        leading=10.8,
        textColor=colors.HexColor("#333333"),
        spaceBefore=1,
    )
    return styles


def build_pdf():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    styles = build_styles()

    doc = SimpleDocTemplate(
        str(OUTPUT_PATH),
        pagesize=A4,
        rightMargin=14 * mm,
        leftMargin=14 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
        title="Rian Oscar CV",
        author="Rian Oscar",
    )

    story = [
        Paragraph("Rian Oscar", styles["Name"]),
        Paragraph("Unity Developer | VR & Interactive Experience Developer", styles["Title"]),
        Paragraph(
            "Jakarta, Indonesia | rianoscar48@gmail.com | "
            "LinkedIn: linkedin.com/in/rian-oscar-jonathan-b4aa8414a | "
            "GitLab: gitlab.com/rianoscar48 | Portfolio: rianoscar.netlify.app",
            styles["Contact"],
        ),
    ]

    story.extend(section("Professional Summary", styles))
    story.append(
        Paragraph(
            "Unity Developer with experience building VR training simulations, metaverse platforms, "
            "interactive installations, touchscreen applications, browser-based virtual tours, and social "
            "AR filters. Skilled in Unity, C#, VR interaction, multiplayer systems, API integration, "
            "hardware integration, local databases, and real-time 3D experiences. Building interactive "
            "experiences with Unity since 2018.",
            styles["Body"],
        )
    )

    story.extend(section("Core Skills", styles))
    skills = [
        "<b>Unity & Programming:</b> Unity, C#, Visual Scripting, Editor Scripting, real-time systems, optimization",
        "<b>VR/XR:</b> SteamVR, Meta Quest 2/3, HTC Vive, Oculus VR Headset, VR interaction, hand tracking",
        "<b>Interactive Systems:</b> Touchscreen, kiosk applications, Kinect body tracking, hardware integration, 3D UI",
        "<b>Multiplayer & Backend:</b> Photon, Nakama, Agora, API integration, local database, asset bundles",
        "<b>Creative Technology:</b> Effect House, Spark AR, krpano, 360 virtual tour, interactive hotspots",
    ]
    for item in skills:
        story.append(Paragraph(item, styles["Body"]))

    story.extend(section("Key Achievements", styles))
    achievements = [
        "Created TikTok and Instagram AR filters that reached more than 30,000 user-generated videos and 5.5M+ views.",
        "Developed a VR experience project for a movie adaptation, translating film concepts into an interactive event experience.",
        "Contributed to a training simulation project for the Indonesian National Armed Forces.",
        "Participated in online events hosted inside Cosmize for Toyota and Mizuho.",
        "Served as a Multimedia Laboratory Assistant while studying at Universitas Gunadarma.",
    ]
    for item in achievements:
        story.append(bullet(item, styles))

    story.extend(section("Work Experience", styles))
    experiences = [
        (
            "Independent Freelance",
            "Unity / Interactive Developer",
            "2024 - Present",
            [
                "Developing Unity, VR, and interactive technology projects for freelance clients.",
                "Built a web-based virtual tour tool for SPBU environments using krpano.",
                "Working on a separate confidential VR training project currently in development.",
            ],
        ),
        (
            "Segaris Media Teknologi",
            "Freelance Unity Developer",
            "2024 - Jun 2026",
            [
                "Continued development of an existing VR training product and related simulation workflows.",
                "Improved training interactions, guided procedures, visual feedback, and application stability.",
            ],
        ),
        (
            "Shinta VR",
            "Unity Developer",
            "2022 - 2024",
            [
                "Developed metaverse, multiplayer, VR, cross-platform, and immersive product features.",
                "Worked on avatar systems, voice communication, chat, room environments, and presentation features.",
                "Supported desktop, mobile, and VR compatibility across interactive products.",
            ],
        ),
        (
            "Segaris Media Teknologi",
            "Unity Developer",
            "2020 - 2022",
            [
                "Built VR training templates, simulation systems, 3D content workflows, and Unity tooling.",
                "Developed desktop and VR interaction systems for educational machine training.",
            ],
        ),
        (
            "Unictive",
            "Unity Developer",
            "2019 - 2020",
            [
                "Created interactive desktop, Kinect, touchscreen, and event installation applications.",
                "Integrated hardware, UI animation, backend workflows, and on-site technical setup.",
            ],
        ),
        (
            "OmniVR",
            "Unity Developer",
            "2018 - 2019",
            [
                "Built VR and interactive experiences using Unity and C#.",
                "Developed early production experience across immersive application workflows.",
            ],
        ),
    ]
    for item in experiences:
        story.append(role(*item, styles))

    story.extend(section("Selected Projects", styles, min_space=45 * mm))
    projects = [
        (
            "Virtual Training",
            "Unity Developer",
            "A VR and desktop training framework for educational machine maintenance, covering guided lessons, interaction systems, troubleshooting workflows, and simulation feedback.",
            [
                "Developed the VR version and built interaction systems for both desktop and VR training flows.",
                "Refactored and optimized the existing Unity codebase to improve efficiency and reduce bugs.",
                "Implemented guided training sequences, maintenance procedures, animation-driven instructions, troubleshooting workflows, and training feedback.",
            ],
            "Unity, C#, VR, SteamVR, Meta Quest 3, HTC Vive Pro, Multiplayer, Visual Scripting, Simulation Systems",
        ),
        (
            "Cosmize",
            "Unity Developer",
            "A cross-platform metaverse product centered on social interaction, avatar customization, personal rooms, and real-time communication.",
            [
                "Refined microphone-based voice communication and improved the in-app chat system.",
                "Contributed to avatar systems, multiplayer features, API integration, and asset bundle workflows.",
                "Supervised development team work and participated in online events hosted inside Cosmize for Toyota and Mizuho.",
            ],
            "Unity, C#, Multiplayer, Agora, Photon, Nakama, Metaverse, iOS, API Integration, Asset Bundles",
        ),
        (
            "Ransverse",
            "Unity Developer",
            "An open-world social metaverse platform with avatars, communication, land customization, and VR support.",
            [
                "Developed presentation room features, multiplayer integrations, mobile improvements, and interactive rooms.",
                "Designed and developed Ransverse Creator for user-facing content creation workflows.",
            ],
            "Unity, C#, Multiplayer, VR, Meta Quest 2, iOS, Avatar Customization, Voice Chat, API Integration",
        ),
        (
            "Zombike",
            "Unity Developer",
            "A VR entertainment application that connects a real stationary bicycle to an immersive cycling and shooting experience.",
            [
                "Researched and developed the initial concept for the interactive VR experience.",
                "Integrated stationary bicycle hardware with Unity to translate physical pedaling into in-game movement.",
                "Developed the application from initial setup through final delivery and performed on-site testing.",
            ],
            "Unity, C#, HTC Vive, SteamVR, Hardware Integration, Interactive Event Installation, Game Development",
        ),
        (
            "Astra Kinect Photobooth",
            "Unity Developer",
            "A touchscreen event installation combining Kinect body tracking with a guided photobooth flow.",
            [
                "Integrated Kinect hardware with Unity for real-time body tracking.",
                "Connected captured photos to backend processing, QR delivery, and print workflows.",
                "Supported on-site installation and technical setup during the event.",
            ],
            "Unity, C#, Kinect, Hand Tracking, Interactive Event Installation, QR Flow, API Integration",
        ),
        (
            "TikTok & Instagram AR Filters",
            "Creative Developer",
            "A collection of social AR filters and mini-games for TikTok and Instagram.",
            [
                "Created interactive AR mechanics, UI assets, sound assets, face tracking experiences, and lightweight mini-games.",
                "Reached more than 30,000 user-generated videos and 5.5M+ views.",
            ],
            "Effect House, Spark AR, Visual Scripting, Face Tracking, 2D Animation, Mini Games",
        ),
    ]
    for item in projects:
        story.append(project(*item, styles))

    story.extend(section("AI & Automation Projects", styles, min_space=30 * mm))
    ai_projects = [
        (
            "Telegram Finance Assistant",
            "Creator & Developer",
            "A Telegram bot that turns messages, voice notes, and receipt photos into categorized spending records.",
            [
                "Built the n8n workflow, with Gemini reading each message and PostgreSQL storing the records.",
                "Added Indonesian money slang, a confirmation step before saving, and daily and monthly reports.",
            ],
            "n8n, Google Gemini, Telegram Bot API, PostgreSQL, Docker",
        ),
        (
            "Kuri Stage Runner",
            "Game Developer & 3D Artist",
            "A three-lane browser runner with 16 stages across four worlds inspired by Indonesian streets.",
            [
                "Modeled the character in Blender and built the original gameplay prototype in Unity.",
                "Rebuilt the game for the browser with Three.js, using Claude Code as a coding partner.",
            ],
            "Three.js, JavaScript, Vite, Blender, Unity, Claude Code",
        ),
        (
            "Personal Automation Launcher",
            "Creator & Developer",
            "A browser extension that brings daily tasks, notes, content planning, and AI tools into one place.",
            [
                "Connected AI through n8n workflows to summarize articles and videos, translate text, and develop ideas.",
                "Developed it with AI coding assistants, backed by automated tests.",
            ],
            "n8n, TypeScript, React, Three.js, Chrome Extension, OpenAI Codex, Claude Code",
        ),
    ]
    for item in ai_projects:
        story.append(project(*item, styles))

    story.extend(section("Education", styles))
    story.append(
        Paragraph(
            "<b>Universitas Gunadarma</b> - Bachelor Degree, Informatics Engineering",
            styles["RoleTitle"],
        )
    )
    story.append(Paragraph("2013 - 2017", styles["Dates"]))

    story.extend(section("Languages", styles))
    story.append(Paragraph("Indonesian, English", styles["Body"]))

    doc.build(story)
    return OUTPUT_PATH


if __name__ == "__main__":
    print(build_pdf())
