Copied from androidx.media3:media3-exoplayer-rtsp 1.8.0 (Apache License 2.0, Copyright The Android Open Source Project).
Only change: `RtspMediaTrack.getInitializationDataFromParameterSet` drops a start code found at the front of a
decoded sprop parameter set. Cameras such as the Tenda IT7 send one, and the stock player crashes on it.

## License

This directory is licensed under the Apache License, Version 2.0. The full text is in
`LICENSE-APACHE-2.0` next to this file. The files were modified as described above; each other
file is unchanged from upstream. The rest of the repository is under the MIT license (see the root `LICENSE`).
