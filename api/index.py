"""Entry point for the hosted backend. Vercel sends every /api request here."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sim"))

from carbonmesh.api import app  # noqa: F401  (Vercel looks for "app" here)
