import os
import tempfile

os.environ["DATA_DIR"] = tempfile.mkdtemp(prefix="perspective-tests-")
os.environ["IMAGE_PROVIDER"] = "mock"
os.environ["VISION_PROVIDER"] = "mock"
os.environ["SEGMENTATION_PROVIDER"] = "mock"
