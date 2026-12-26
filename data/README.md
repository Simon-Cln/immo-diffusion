# Data

## open-images-interiors.csv

49 interior photographs (16 bedrooms, 16 kitchens, 14 living rooms, 2 kitchen
and dining rooms, 1 bathroom) taken from the validation split of
[Open Images](https://storage.googleapis.com/openimages/web/index.html).

- **Selection.** Images with a human-verified label among Living room,
  Bedroom, Dining room, Kitchen and Bathroom, no label for a person, animal,
  text or drawing, no rotation flag, and a CC BY 2.0 licence. 169 images
  matched; 120 were drawn at random with a fixed seed and viewed; 49 wide views
  of a room were kept by eye and close-ups were discarded.
- **Licence.** Each row gives the licence, author, title and original page as
  listed by Open Images. All 49 are listed as CC BY 2.0. Open Images states
  that it does not guarantee these listings; they have not been re-checked
  against the original pages.
- **Size.** As distributed by Open Images: longest side 1024 pixels.
- **Not in the repository.** The photographs are fetched by
  `python scripts/fetch_open_images.py` into `data/interiors/`, which is
  ignored by git. The script also surveys each image for up to 24 straight
  edges, used as locks.

Locks on this set are detected automatically. They are long, well-contrasted
straight edges, not necessarily parts of the building: a table edge counts.
This is enough to measure the measurement, since the injected displacement is
known for every pixel. It is not a set of annotated structural locks.
