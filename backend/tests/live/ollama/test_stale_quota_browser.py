"""Current quota display over real retained provider observations and real IAM."""

import asyncio
import json
import re
import shutil
from dataclasses import replace
from pathlib import Path

from agentmonitor.composition.bootstrap import create_iam_application
from agentmonitor.foundation.application import LifecycleHooksV1

from backend.tests.integration.api.test_iam_http import _installation, _running
from backend.tests.live.ollama.test_cloud_registry_revision_admission import (
    _private_real_copy,
)


def test_stale_quota_never_shown_as_current_capacity(tmp_path: Path) -> None:
    reports, iam = tmp_path / "reports", tmp_path / "iam"
    reports.mkdir(mode=0o700)
    iam.mkdir(mode=0o700)
    _private_real_copy(reports)
    config = reports / "isolated.env"
    config.write_text("")
    config.chmod(0o600)
    readers = create_iam_application(config, reports, lifecycle=LifecycleHooksV1())
    readers.state.lifecycle.hooks = replace(readers.state.lifecycle.hooks, tasks=())
    app, credential = _installation(iam)
    app.state.lifecycle.hooks = replace(app.state.lifecycle.hooks, tasks=())
    app.state.observation_ports = readers.state.observation_ports

    async def exercise() -> None:
        async with _running(app) as origin:
            process = await asyncio.create_subprocess_exec(
                "node",
                "frontend/tests/browser/stale_quota.mjs",
                origin,
                cwd=Path(__file__).resolve().parents[4],
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
            )
            try:
                output, _ = await asyncio.wait_for(
                    process.communicate(
                        json.dumps({"credential": credential}).encode()
                    ),
                    150,
                )
            finally:
                if process.returncode is None:
                    process.terminate()
                    await asyncio.wait_for(process.wait(), 10)
            assert process.returncode == 0, output.decode()
            assert re.fullmatch(
                rb"STALE QUOTA BROWSER: PASSED windows=[1-9][0-9]*\n", output
            )

    try:
        asyncio.run(exercise())
    finally:
        shutil.rmtree(reports)
        shutil.rmtree(iam)
