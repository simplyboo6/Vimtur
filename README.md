# Media viewer and organiser

![Preview Image](screenshots/gallery.png)

## Features

- Web-based mobile-friendly interface
- Video, gif and image support
- Tagging media
- Auto-Tagging of images using image classification (ONNX Runtime)
- Auto-Captioning of images into searchable text using an on-device ONNX caption model
- Various forms of searching (keyword full-text, tag/actor filters, ratings, resolution, type and sorting)
- Metadata support for Artist/Album/Title/[People/Actors]
- Auto-scraped metadata from files where possible
- Internal image gallery for faster browsing (with video previews)
- Thumbnail generation for all media
- Auto-transcode videos for web-browser compatibility (both streaming and optional caching)
- Import and export database to JSON format
- Rating system
- Custom video player supporting quality selection and video previews
- Media recommendations based upon your tags, actors and ratings.
- Automatic image clone detection and viewer using perceptual hashing.
- Playlists
- Download with gallery-dl or yt-dlp
- Support for SQLite (default) and MongoDB

## Quick-Start

1. Install Docker Engine and the Compose plugin (https://docs.docker.com/engine/install).
2. Run `DATA_DIR=/home/user/Pictures CACHE_DIR=/home/user/cache docker compose up -d` (change `DATA_DIR` and `CACHE_DIR`; add `--build` to build this checkout instead of pulling the published `simplyboo6/vimtur:6` image).

This will start an instance of the program listening on [http://localhost:3523](http://localhost:3523) (override with `PORT`) and create a SQLite database at `${CACHE_DIR}/vimtur.db`. The data directory will not be modified.

## Notes

- Requirements (outside of Docker)
  - Node 24 or newer (the SQLite backend uses the built-in `node:sqlite`).
  - ffmpeg for transcoding and thumbnails.
  - ImageMagick (`convert`/`identify`) for thumbnails, EXIF rotation and transcode metadata. The `gm`
    module is configured with `imageMagick: true`, so GraphicsMagick alone is not sufficient.
  - Optional: `pngquant`, `gallery-dl` and `yt-dlp` for the optimiser and downloader tasks.
- Video caching is optional (disabled by default) and takes a lot of space; keyframe caching is enabled by default. All videos are transcoded to be h264 and HLS compatible on the fly. Enabling caching will allow faster load times.
- When pre-caching it's possible to quickly skip through videos and loading times are minimal. Otherwise expect about 5s on initial load (or slightly more on the first time) and 5s every time you seek to an unbufferred segment.
- Videos by default are transcoded to 240p, 480p, 720p and 1080p for streaming and 240p for caching. If the source is h264 and no scaling has been applied it copies the video data. This is quicker, and higher quality, but takes up more space. These are configurable options. It could be configured to only transcode to a low-quality for browsing.
- Tested on Ubuntu 18.04 64-bit.
- SQLite is the default database and needs no extra service. MongoDB is still supported: run `./start-mongodb.sh`, then set `DATABASE=mongodb`, `DATABASE_URI` and `DATABASE_DB`.
- Keyword search is backend-specific. SQLite (the default) splits the query on whitespace and matches any term, so quoted phrases and `-` negation are not supported there. The MongoDB backend passes the query to `$text`, which does support quoted phrases and negation.
- All code is TypeScript and the UI framework is Angular.
- Auto-tagging runs entirely on the CPU with prebuilt ONNX Runtime binaries; typical models classify in the tens of
  milliseconds per image depending on the model and CPU class.
- Auto-tagging requires internet connectivity the first time a model is used. The MobileNet classifier models are
  downloaded from the ONNX Model Zoo Hugging Face mirror; the default zero-shot SigLIP-2 pack is a third-party
  Hugging Face conversion. Every file is verified by checksum before use. Media is all classified locally. Further
  classifications with that model will use the cached download.
- Auto-captioning downloads a ~1 GB BLIP pack from a public Hugging Face conversion on first use, verifies each file
  by sha256 and then runs entirely on the CPU. Captions are stored on the media record and included in the keyword
  search. Expect a few seconds per still on older CPUs; it is an import-time background task, not an interactive one.
- The downloaders can be found under the Download Files task under the Config tab.

### Github Sponsors

If you'd like to donate towards development you can [here](https://github.com/sponsors/simplyboo6). Never feel obligated to do so, I'll always provide support and respond to requests through issues.

## Docker

The server can be run as a Docker instance. Published images are multi-arch (`linux/amd64` and `linux/arm64`), and `docker compose` selects the matching one automatically. It accepts the following environment variables:

- (required) DATA_DIR - The path to the media library.
- (required) CACHE_DIR - The directory to cache thumbnails and videos and, with SQLite, store the database. Cannot be inside the DATA_DIR.
- (optional) CONFIG_PATH - The location of a config.json layered on top of the defaults. There is no default file; without it the configuration comes from the server defaults and the database overlay. For the format of this file see the type Configuration.Main.
- (optional) USERNAME - A username to login with. PASSWORD also required.
- (optional) PASSWORD - A password to login with. USERNAME required too.
- (optional) PORT - The host port to publish the instance on. Default 3523.
- (optional) DATABASE - Either `sqlite` (default) or `mongodb`. SQLite DB is created in the cache dir and called vimtur.db.
  - If using `mongodb` then you must also set `DATABASE_URI` to a MongoDB connection string (eg `mongodb://localhost`) and `DATABASE_DB` to the database name.
- (optional) DATABASE_PATH - The directory to keep the SQLite database in; the database file inside it is called vimtur.db. Defaults to `${CACHE_PATH}`, and the directory must already exist. For Docker, mount it when it is outside the cache directory.

Note: `PORT`, `CONFIG_PATH`, `USERNAME`, `PASSWORD`, `DATABASE*`, `CACHE_PATH` and `DATA_PATH` also work when starting the NodeJS app natively; `DATA_DIR` and `CACHE_DIR` are only compose substitutions for the two volume mounts.

### External MongoDB

SQLite is the default; MongoDB is opt-in. `./start-mongodb.sh` runs a MongoDB container on the host's port 27017, or point at your own server, then:

`DATA_DIR=/home/user/Pictures CACHE_DIR=/home/user/cache DATABASE=mongodb DATABASE_URI=mongodb://root:root@host.docker.internal:27017 DATABASE_DB=photos docker compose up -d`

Inside the container `host.docker.internal` reaches the host (the compose file maps it to the host gateway); use the real host name or address for a MongoDB running elsewhere. The `DATABASE*` variables are forwarded to the container, and `env-mongodb.sh` sets the same ones for a native run.

## Screenshots

### Gallery

![Preview Image](screenshots/gallery.png)

### Video Player

![Preview Image](screenshots/video-player.png)

### Viewer

![Preview Image](screenshots/viewer.png)

### Search

![Preview Image](screenshots/search.png)

### Metadata

![Preview Image](screenshots/metadata.png)

### Configuration

![Preview Image](screenshots/config.png)

## Upgrades

### General Guidance

When upgrading major releases upgrades are only supports sequentially. For example going from version 4 to 5 is okay and going from 3 to 4 is okay (with notes below). However you can't directly go from 3 to 5, you must first go to 4 and make sure that all updates have completed first.

### Upgrade from V4 to V5

Version 5 removes command line arguments in favour solely of environment variables. The only previously used flag was `-c` or `--config`, this is now replaced by `CONFIG_PATH`.

### Upgrade from V3 to V4

Version 4 brings a number of improvements to the server-side to reduce RAM usage to be more scaleable. This has meant a major rearchitecting of the server-side. During this support for SQL has been dropped and Vimtur 4 has switched to Mongo. The good news is upgrading is reasonably easy using the export and import tools.
Note that during the upgrade the hashing mechanism will change from doing md5 sum's of the entire file to following SubDB's model of the first and last 64kbs. Another notable change is that
during upgrade the library needs to be partially re-cached to support multiple quality levels. This is more file shuffling than encoding.

1. **Exporting**
   Before upgrading you need to run the export script. To do this from the Docker variant make sure the server is running and then execute the following commands:
   ```
   docker-compose exec node /bin/sh -c 'DUMP_FILE=/tmp/upgrade.json node /opt/app/utils/export_json.js'
   docker-compose exec node /bin/sh -c 'cat /tmp/upgrade.json' > vimtur-backup.json
   ```
   If running outside of Docker run:
   ```
   node utils/export_json.js <path/to/config.json>
   ```
   You need to replace the config path above or otherwise remove it and use the environment variables. The command will generate a file called _output.json_.
2. **Upgrading**
   At this point upgrade your source code to the latest version by doing a git pull.
3. **Importing**
   For the Docker version, bringup a fresh environment using the quick-start instructions then run:
   ```
   ./import.sh vimtur-backup.json
   ```
   For the native version run:
   ```
   node src/utils/import-json.js [-c /path/to/config.json] -f output.json
   ```
   The above command should be configured with the same environment variables or config file as running the program.

## Licenses

### Font Awesome

Note that this project uses icons from the free Font Awesome library. The license can be found [here](https://fontawesome.com/license).
