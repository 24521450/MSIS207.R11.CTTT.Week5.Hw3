# Implementation audit

| Risk encountered | Adjustment and verification |
| --- | --- |
| Reusing Ex 2 as-is retained three unrelated rooms. | Replaced the room enum, filtered inserts at the MongoDB change-stream query, and checked both allowed rooms and unknown channels. |
| A viewport media query does not satisfy the drawer contract. | Switched to a container query. Browser checks exercise the boundary at 599 and 600 CSS px and validate target size. |
| A Git checkout and build do not establish a live deployment. | Added a Render Blueprint and separated the local evidence from the public URL that needs real credentials. |
| Automated accessibility audits cover only testable rules. | Ran Lighthouse Accessibility on a signed-in fixture and checked keyboard drawer behavior with the browser suite. |
| Chromium rounded 599.99 px to the boundary in the first browser test. | Used the explicit container range `width < 600px`, then reran at 599 and 600 px. |
