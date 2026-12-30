# [Xebrine](https://xebrine.com)
Xebrine (pronounced *zeh-brine* and named after zebrine, just with an X cuz im cool) is a highly customizable, heavy-duty music player designed for massive local libraries, power users, and long listening sessions. Xebrine is also an [elementary radio app](https://xebrine.com/radio), wrapping around [radio-browser.info](https://www.radio-browser.info/). Xebrine also has an experimental [Electron wrapper](https://github.com/xebrine/electron) for Linux and Windows and is backed by a [Cloudflare Worker](worker) for the online stuff, like [powering a remote controller](https://github.com/xebrine/xebremote).

Made as a non-replacing spiritual successor to [Voxity](https://github.com/exerinity/voxity), Xebrine brings a noticably larger set of features, a more natural and friendly UI, and some absolutely bizarre things.

Xebrine is written in about 29,000 lines of TypeScript (19K being TSX) and 9.9K lines of CSS and is built with Vite. And again, it's all hosted as a Cloudflare Worker.

The best way to summarise the difference between Xebrine and Voxity is: Xebrine is an experience, Voxity is a tool. Corny, I know. To be more colourful, Xebrine is a React chonker and Voxity is a vanilla JS workhorse.

### [Open Meta site](https://meta.xebrine.com) - [Organization (more repos)](https://github.com/xebrine)

> [!IMPORTANT]
> Because Xebrine needs the File System Access API for the file scanning functionality (basically the heart), it will only work on Chromium browsers on desktop and Android; and hence will not work on iPhone, Mozilla Firefox, and basically anywhere not Chromium. However, radio should work fine outside Chromium.
> Further, Voxity is *decently lightweight* for what it does; **Xebrine is not a lightweight player at all - it is heavy, by design.** If you're conscious about RAM usage, you probably shouldn't use this. (although, it uses about 200 to 350 MB, which is not bad compared to Spotify using 1 GB+...)
>
> Also, on a side-tangent, in a world [where CEOs of $850B+ AI companies say its wasteful to own RAM](https://x.com/pubity/status/2116213541304746415), [why would you not want to use whats yours...?](https://www.reddit.com/r/memes/comments/mzgs0e/i_paid_for_the_whole_pc_im_gonna_use_the_whole_pc/) I know this sounds morbidly out of place, but what I'm trying to say is RAM optimization isn't really the main goal here.

[![](https://i.exerinity.com/xeb_8.png)](https://i.exerinity.com/xeb_8.png)

## List of features
This list is rudimental and not exhaustive - for a full list, check https://meta.xebrine.com/features
- Folder scanning via the File System Access API into IndexedDB and sorted properly
- Three different search types: a simple filter, a more natural algorithmical search, and a "Deep search" to find songs based on morsels of metadata
- [Last.fm scrobbling](https://xebrine.com/lastfm)
- [A remote control](https://xebrine.com/remote)
- Online lyric searching and displaying, with click-to-jump lines from [LRCLIB](https://lrclib.net)
- A Spotify-inspired lyrics canvas creator, where you can generate images of selected lines (see screenshots)
- An "auto mix" feature which attempts to beat match songs with a transition duration of your choosing
- A fullscreen player with everything at a glance and the cover art as a background (see screenshots)
- The player bar can be made compact or comfortable, top or bottom, and has drawers for scanning & auto mix
- Context menus with right-click drag actions
- Playlist scanning and aggregation via M3U/PLS files
- Radio station searching, listening and voting courtesy of [radio-browser](https://www.radio-browser.info/)

## Screenshots
For more, see https://exerinity.com/projects/xebrine/screenshots
### Fullscreen player
[![](https://i.exerinity.com/xeb_4.png)](https://i.exerinity.com/xeb_4.png)
### Lyrics image creator
[![](https://i.exerinity.com/xeb_9.png)](https://i.exerinity.com/xeb_9.png)
### Layout
[![](https://i.exerinity.com/xeb_5.png)](https://i.exerinity.com/xeb_5.png)

## Electron
There is a rudimental Electron wrapper of Xebrine for Linux and Windows, which (for both platforms) gives you a better and faster scanner and (for Linux) MPRIS support. 

**Repository**: https://github.com/xebrine/electron

**Download**: https://meta.xebrine.com/download

## License
Xebrine is available under the [MIT License](LICENSE)