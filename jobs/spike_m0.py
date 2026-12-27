"""Kaggle job: run the M0 feasibility spike on the notebook's GPU."""

import subprocess


def sh(command: str) -> None:
    print(f"$ {command}", flush=True)
    subprocess.run(command, shell=True, check=True)


sh("nvidia-smi --query-gpu=name,memory.total --format=csv")
sh("git clone --depth 1 https://github.com/Simon-Cln/immo-diffusion /kaggle/working/repo")
sh("pip install -q -e '/kaggle/working/repo[cuda]'")
sh(
    "cd /kaggle/working/repo && "
    "python scripts/spike_m0.py --backend cuda --out /kaggle/working/spike"
)
sh("rm -rf /kaggle/working/repo")
