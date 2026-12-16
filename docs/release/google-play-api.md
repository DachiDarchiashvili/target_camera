# Enable the Google Play Android Developer API

Publishing to Google Play from CI (`eas submit`, run by
[the release workflow](../../.github/workflows/release.yml)) goes through the
**Google Play Android Developer API** (`androidpublisher.googleapis.com`). The
API must be enabled in the Google Cloud project that owns the service account.
Creating the service account and inviting it in the Play Console is not enough.

## Enable it

1. Open the Google Cloud Console and select the project that owns the service
   account used for `GCP_SA_KEY`.
2. Go to **APIs & Services → Library**, search for **Google Play Android
   Developer API** and click **Enable**.
   Direct link: `https://console.developers.google.com/apis/api/androidpublisher.googleapis.com/overview?project=<PROJECT_ID>`
3. Wait a few minutes for the change to propagate before releasing again.

You only need to do this once per Google Cloud project.

## Symptom when it is disabled

The build succeeds, then the **Submit to Play Store** step fails after a few
minutes with:

```
Google Play rejected the request (HTTP 403): Google Play Android Developer API
has not been used in project <PROJECT_NUMBER> before or it is disabled.
```

The error message contains the project number and a link to enable the API.
Enable it, then re-run the submission. You can resubmit the existing build
from the submission page on expo.dev, or re-run the failed workflow job, so you
don't have to build again.

## Related one-time setup

See "One-time setup" under "Release to Google Play" in the [README](../../README.md#release-to-google-play)
for the service account, Play Console permissions and GitHub secrets.
