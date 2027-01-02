# Film sources

The working film is an 8 second fictional spot for **Still**, a fictional focus
app. It is assembled from three licensed stock clips and a designed end card.
The clips are free to use under the Coverr license. No attribution is required,
but the sources are recorded here for provenance.

- Coffee pour: https://coverr.co/videos/pouring-coffee-into-a-mug-1176
- Handwriting: https://coverr.co/videos/close-up-of-handwriting-in-notebook
- Home office: https://coverr.co/videos/woman-sitting-down-at-her-desk-in-her-home-office-6752

License: https://coverr.co/license

The final cut, titles and end card are original to this repository. The sponsor,
the product and the destination are fictional.

The ambient bed is generated with ffmpeg. The end card, titles and edit are
original to this repository. The film is a demo, not a real campaign.

The image placement uses a title free crop of the home office shot from
the finished cut. Export it from the repository root with this command.

```sh
ffmpeg -ss 5.65 -i assets/still-matinee.mp4 -an -vf 'crop=1024:576:256:0' -frames:v 1 -q:v 2 assets/still-morning.jpg
```
