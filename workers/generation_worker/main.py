"""Worker boundary for heavy providers.

The MVP keeps mock jobs in FastAPI BackgroundTasks. This process validates the
runtime boundary and is the place to connect Celery/Redis without changing API
or frontend contracts.
"""

from __future__ import annotations

import logging
import time


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.info("generation worker ready; mock jobs run in the API process")
    try:
        while True:
            time.sleep(30)
    except KeyboardInterrupt:
        logging.info("generation worker stopped")


if __name__ == "__main__":
    main()
