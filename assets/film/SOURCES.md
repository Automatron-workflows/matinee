# Film sources

The working film is an 8 second fictional spot for **Still**, a fictional focus
app. It is assembled from three licensed stock clips.
The clips are free to use under the Coverr license. No attribution is required,
but the sources are recorded here for provenance.

- Coffee pour: https://coverr.co/videos/pouring-coffee-into-a-mug-1176
- Handwriting: https://coverr.co/videos/close-up-of-handwriting-in-notebook
- Home office: https://coverr.co/videos/woman-sitting-down-at-her-desk-in-her-home-office-6752

License: https://coverr.co/license

## Edit

The eight second cut uses the footage and ambient track from the previous
Matinee edit at revision `da05a40`. The sound was generated with FFmpeg.
The sponsor, product and destination are fictional.

The source ranges below count from frame zero and include both endpoints.
The crop values give width, height, left and top in pixels. Reframing keeps
the original lettering and rules outside the picture.

| Shot | Frames | Crop |
| --- | --- | --- |
| Coffee | 1 through 64 | 928 × 522 at 208, 0 |
| Notebook | 67 through 130 | 1024 × 576 at 256, 0 |
| Desk | 134 through 197 | 1024 × 576 at 256, 0 |

Each shot plays for 64 frames at 24 frames per second. The 1280 × 720
film opens on the poster and holds the last desk shot through completion.
The transcript describes these three shots and the sound.

The image placement uses a separate still from the earlier edit. To
reproduce it from the repository root, run the following commands.

```sh
git show da05a40:assets/still-matinee.mp4 > /tmp/matinee-source.mp4
ffmpeg -ss 5.65 -i /tmp/matinee-source.mp4 -an -vf 'crop=1024:576:256:0' -frames:v 1 -q:v 2 assets/still-morning.jpg
```
