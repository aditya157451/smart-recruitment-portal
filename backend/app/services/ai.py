"""AI resume assistant (optional bonus module).

ADVISORY ONLY: output is shown to HR as a suggestion. It never changes an
application's status and is never used to select or reject anyone.

Providers
- "local" (default): rule-based keyword matching. No data leaves the server,
  no API key needed. Limited: it only finds skills on its keyword list.
- "openai": sends extracted resume text (first 5 pages, max ~12k chars) plus
  the form fields to the OpenAI Chat Completions API and asks for JSON.
  Needs OPENAI_API_KEY in .env. Falls back to "local" if the call fails.
"""
import json
import re

import httpx

from app.core.config import settings
from app.models import Application
from app.schemas import AISuggestion, AISummary

DISCLAIMER = (
    "AI-generated, advisory only. It may miss or misread information and must not be used on its own "
    "to shortlist, select or reject a candidate. Always review the resume yourself."
)

SKILL_KEYWORDS = {
    "python", "java", "javascript", "typescript", "c++", "c#", "go", "rust", "php", "ruby", "kotlin", "swift",
    "react", "angular", "vue", "next.js", "node.js", "express", "django", "flask", "fastapi", "spring",
    "html", "css", "tailwind", "sql", "postgresql", "mysql", "mongodb", "redis",
    "docker", "kubernetes", "aws", "azure", "gcp", "linux", "git", "ci/cd", "terraform",
    "machine learning", "deep learning", "pytorch", "tensorflow", "scikit-learn", "pandas", "numpy",
    "nlp", "computer vision", "llm", "data analysis", "power bi", "tableau", "excel", "statistics",
    "figma", "ui/ux", "android", "ios", "flutter", "react native",
    "selenium", "pytest", "jest", "testing", "cybersecurity", "networking",
    "communication", "recruitment", "project management", "agile", "scrum",
}

QUAL_PATTERNS = [
    (r"\b(ph\.?d|doctorate)\b", "Doctorate"),
    (r"\b(m\.?tech|m\.?sc|mca|mba|master'?s?|m\.?e\.?)\b", "Master's degree"),
    (r"\b(b\.?tech|b\.?sc|bca|b\.?e\.?|bachelor'?s?|b\.?com|b\.?a\.?)\b", "Bachelor's degree"),
    (r"\bdiploma\b", "Diploma"),
    (r"\b(certified|certification|certificate)\b", "Professional certification(s) mentioned"),
]

CATEGORIES = [
    ("Machine Learning / Data Science", {"python", "machine learning", "deep learning", "pytorch", "tensorflow", "scikit-learn", "nlp", "computer vision", "llm", "pandas", "numpy", "statistics"}),
    ("Data Analyst", {"sql", "excel", "power bi", "tableau", "data analysis", "pandas", "statistics"}),
    ("Backend Development", {"python", "java", "go", "node.js", "django", "flask", "fastapi", "spring", "express", "postgresql", "mysql", "mongodb", "redis", "sql"}),
    ("Frontend Development", {"javascript", "typescript", "react", "angular", "vue", "next.js", "html", "css", "tailwind"}),
    ("DevOps / Cloud", {"docker", "kubernetes", "aws", "azure", "gcp", "linux", "ci/cd", "terraform"}),
    ("Mobile Development", {"android", "ios", "flutter", "react native", "kotlin", "swift"}),
    ("QA / Testing", {"selenium", "pytest", "jest", "testing"}),
    ("UI/UX Design", {"figma", "ui/ux"}),
    ("HR / Operations", {"recruitment", "communication", "project management", "agile", "scrum"}),
]


def _find_skills(text: str) -> list[str]:
    low = text.lower()
    found = []
    for kw in sorted(SKILL_KEYWORDS):
        if re.search(r"(?<![\w])" + re.escape(kw) + r"(?![\w])", low):
            found.append(kw)
    return found


def _local_summary(app: Application, resume_text: str) -> AISummary:
    combined = " ".join([resume_text, " ".join(app.skills), app.experience_summary or ""])
    skills = sorted(set(_find_skills(combined)) | {s.lower() for s in app.skills})

    quals: list[str] = []
    low = resume_text.lower()
    for pattern, label in QUAL_PATTERNS:
        if re.search(pattern, low) and label not in quals:
            quals.append(label)
    form_qual = {"high_school": "High school", "diploma": "Diploma", "bachelors": "Bachelor's degree",
                 "masters": "Master's degree", "doctorate": "Doctorate", "other": "Other"}[app.qualification.value]
    quals.insert(0, f"Stated on form: {form_qual}")

    highlights = [f"{app.experience_years} year(s) of experience stated on the form."]
    years = re.findall(r"(\d{1,2})\+?\s*(?:years|yrs)", low)
    if years:
        highlights.append(f"Resume mentions durations of up to {max(int(y) for y in years)} years.")
    if app.experience_summary:
        highlights.append("Candidate summary: " + app.experience_summary[:200])

    skill_set = set(skills)
    scored = []
    for name, keys in CATEGORIES:
        matched = sorted(skill_set & keys)
        if matched:
            scored.append((len(matched), name, matched))
    scored.sort(key=lambda t: (-t[0], t[1]))
    suggestions = [
        AISuggestion(category=name, reason=f"Matched {n} related skill(s): {', '.join(matched[:6])}.")
        for n, name, matched in scored[:3]
    ]
    if not suggestions:
        suggestions = [AISuggestion(category="General / Unclassified", reason="No skills on the keyword list were found.")]

    return AISummary(
        provider="local",
        model="rule-based keyword matcher",
        skills=skills,
        qualifications=quals,
        experience_highlights=highlights,
        suggested_categories=suggestions,
        disclaimer=DISCLAIMER,
    )


def _openai_summary(app: Application, resume_text: str) -> AISummary:
    prompt = {
        "form": {
            "qualification": app.qualification.value,
            "skills": app.skills,
            "experience_years": float(app.experience_years),
            "experience_summary": app.experience_summary,
        },
        "resume_text": resume_text[:12000],
        "categories_to_choose_from": [c for c, _ in CATEGORIES],
    }
    system = (
        "You summarise resumes for an HR reviewer. Reply with JSON only, keys: skills (list of strings), "
        "qualifications (list), experience_highlights (list, max 4), suggested_categories (list of up to 3 "
        "objects with category and reason, one sentence each). Do not judge whether to hire the candidate."
    )
    resp = httpx.post(
        "https://api.openai.com/v1/chat/completions",
        headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
        json={
            "model": settings.OPENAI_MODEL,
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": json.dumps(prompt)},
            ],
        },
        timeout=30,
    )
    resp.raise_for_status()
    data = json.loads(resp.json()["choices"][0]["message"]["content"])
    return AISummary(
        provider="openai",
        model=settings.OPENAI_MODEL,
        skills=[str(s) for s in data.get("skills", [])][:40],
        qualifications=[str(q) for q in data.get("qualifications", [])][:10],
        experience_highlights=[str(h) for h in data.get("experience_highlights", [])][:4],
        suggested_categories=[AISuggestion(**s) for s in data.get("suggested_categories", [])][:3],
        disclaimer=DISCLAIMER,
    )


def summarise(app: Application, resume_text: str) -> AISummary:
    if settings.AI_PROVIDER == "openai" and settings.OPENAI_API_KEY:
        try:
            return _openai_summary(app, resume_text)
        except Exception:
            result = _local_summary(app, resume_text)
            result.provider = "local (fallback: OpenAI call failed)"
            return result
    return _local_summary(app, resume_text)
