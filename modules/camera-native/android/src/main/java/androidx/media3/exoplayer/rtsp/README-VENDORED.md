Copied from androidx.media3:media3-exoplayer-rtsp 1.8.0 (Apache License 2.0, Copyright The Android Open Source Project).
Only change: `RtspMediaTrack.getInitializationDataFromParameterSet` drops a start code found at the front of a
decoded sprop parameter set. Cameras such as the Tenda IT7 send one, and the stock player crashes on it.
