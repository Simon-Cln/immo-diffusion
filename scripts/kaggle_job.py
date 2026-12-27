"""Run a Python script on a Kaggle GPU and bring its outputs back.

Kaggle runs the script as a private notebook of the account that owns the API
token. The script must write what it wants returned under /kaggle/working.

    export KAGGLE_API_TOKEN=...            # from kaggle.com, Settings, API
    python scripts/kaggle_job.py run jobs/spike_m0.py --name keystone-m0-spike --out runs/kaggle/m0
    python scripts/kaggle_job.py quota

Requires `pip install kagglesdk`. The account must be phone-verified for the
notebook to have internet access, which the jobs need to fetch weights.
"""

from __future__ import annotations

import argparse
import os
import sys
import time
import urllib.request
from pathlib import Path
from typing import Any


def _client() -> Any:
    from kagglesdk import KaggleClient

    token = os.environ.get("KAGGLE_API_TOKEN")
    if not token:
        sys.exit("KAGGLE_API_TOKEN is not set")
    return KaggleClient(api_token=token).kernels.kernels_api_client


def _username(api: Any) -> str:
    from kagglesdk.kernels.types import kernels_api_service as service
    from kagglesdk.kernels.types import kernels_enums as enums

    request = service.ApiListKernelsRequest()
    request.group = enums.KernelsListViewType.PROFILE
    kernels = api.list_kernels(request).kernels
    if not kernels:
        sys.exit("cannot find the account name: it has no notebook yet; pass --user")
    return str(kernels[0].ref.split("/")[0])


def quota(_: argparse.Namespace) -> int:
    from kagglesdk.kernels.types import kernels_api_service as service

    stats = _client().get_accelerator_quota_statistics(
        service.ApiGetAcceleratorQuotaStatisticsRequest()
    )
    gpu = stats.gpu_quota
    used = gpu.time_used.total_seconds()
    total = gpu.total_time_allowed.total_seconds()
    print(
        f"GPU: {used / 3600:.1f} h used of {total / 3600:.0f} h; resets {stats.quota_refresh_time}"
    )
    return 0


def run(args: argparse.Namespace) -> int:
    from kagglesdk.kernels.types import kernels_api_service as service

    api = _client()
    user = args.user or _username(api)
    request = service.ApiSaveKernelRequest()
    request.slug = f"{user}/{args.name}"
    request.new_title = args.name
    request.text = args.script.read_text(encoding="utf-8")
    request.language = "python"
    request.kernel_type = "script"
    request.is_private = True
    request.enable_gpu = not args.cpu
    request.enable_internet = True
    saved = api.save_kernel(request)
    if saved.error:
        sys.exit(f"Kaggle refused the job: {saved.error}")
    print(f"started {saved.ref} (version {saved.version_number})", flush=True)

    status_request = service.ApiGetKernelSessionStatusRequest()
    status_request.user_name, status_request.kernel_slug = user, args.name
    deadline = time.monotonic() + args.timeout
    status = "unknown"
    while time.monotonic() < deadline:
        time.sleep(args.poll)
        response = api.get_kernel_session_status(status_request)
        status = str(response.status).rsplit(".", 1)[-1].lower()
        print(f"  {status}", flush=True)
        if status in {"complete", "error", "cancel_acknowledged", "cancelacknowledged"}:
            if response.failure_message:
                print(f"  failure: {response.failure_message}")
            break
    else:
        print("timed out waiting; the job may still be running on Kaggle")
        return 2

    output_request = service.ApiListKernelSessionOutputRequest()
    output_request.user_name, output_request.kernel_slug = user, args.name
    output = api.list_kernel_session_output(output_request)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "log.txt").write_text(output.log or "", encoding="utf-8")
    for item in output.files:
        target = args.out / item.file_name
        target.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(item.url, target)  # noqa: S310
        print(f"  fetched {item.file_name}")
    print(f"{status}; outputs in {args.out}")
    return 0 if status == "complete" else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawTextHelpFormatter
    )
    commands = parser.add_subparsers(dest="command", required=True)
    job = commands.add_parser("run", help="run a script on Kaggle and fetch its outputs")
    job.add_argument("script", type=Path)
    job.add_argument("--name", required=True, help="notebook slug, lower case with dashes")
    job.add_argument("--out", type=Path, required=True)
    job.add_argument("--user", help="Kaggle account name; found from the token by default")
    job.add_argument("--cpu", action="store_true", help="do not request a GPU")
    job.add_argument("--timeout", type=int, default=3600, help="seconds to wait")
    job.add_argument("--poll", type=int, default=30, help="seconds between status checks")
    job.set_defaults(func=run)
    commands.add_parser("quota", help="show the GPU time left this week").set_defaults(func=quota)
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
