---
displayName: New component
triggers:
  - provider: github
    event: issue_labeled
    filter:
      labels:
        in: [agent]
x-check-every-seconds: 60
---
Build the component from the issue. GitHub cannot reach this computer, so `npm run factory` looks for issues with the label every x-check-every-seconds.
