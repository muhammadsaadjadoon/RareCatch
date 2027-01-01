"""Tests use their own empty storage folder, never the real one."""

import os
import tempfile

os.environ["RARECATCH_STORAGE"] = tempfile.mkdtemp(prefix="rarecatch-test-")
