# helper
def T(**kwargs):
    required = ["zh-Hans","zh-Hant","en","ja","ko","es","fr","de","pt","ru"]
    missing = [k for k in required if k not in kwargs]
    if missing:
        raise SystemExit(f"missing langs {missing}")
    return kwargs

def src(title, url):
    return {"title": title, "url": url}

AA = {"title": "Artificial Analysis leaderboard", "url": "https://artificialanalysis.ai/leaderboards/models"}
LM = {"title": "LMArena", "url": "https://lmarena.ai/"}
AA_FABLE = {"title": "GPT-6.2 Astra vs Claude Fable 5.2 — Artificial Analysis", "url": "https://artificialanalysis.ai/models/comparisons/gpt-6-2-astra-vs-claude-fable-5-2"}
AA_CARBON = {"title": "GPT-6.2 Astra vs Gemini 4 Carbon — Artificial Analysis", "url": "https://artificialanalysis.ai/models/comparisons/gpt-6-2-astra-vs-gemini-4-carbon"}
AA_FABLE_CARBON = {"title": "Claude Fable 5.2 vs Gemini 4 Carbon — Artificial Analysis", "url": "https://artificialanalysis.ai/models/comparisons/claude-fable-5-2-vs-gemini-4-carbon"}
