# Segmentation

Provider order: SAM 3.1 → alternative compatible → manual selection → mock. A provider must return a mask path, bounding box, confidence, instance id, concept, preservation action and editability. Model-specific tensors must never cross the provider boundary.
