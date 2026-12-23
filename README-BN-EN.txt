VCAJ CRICKET — GOOGLE ANALYTICS 4 SETUP

Measurement ID: G-0E3C7NKZ6Q

FILES
- analytics.js: shared GA4 tracking loader.
- HTML-SNIPPET.txt: exact line to add to each HTML page.

INSTALL
1. Download and extract this ZIP.
2. Upload analytics.js to the ROOT of the vcaj-cricket GitHub repository
   (same folder as index.html, players.html, teams.html, etc.).
3. Open each public HTML page in GitHub and add this line inside <head>:
   <script src="analytics.js"></script>
4. Save/commit the changes.
5. Check the deployed website and open Google Analytics > Reports > Realtime.

ADD TO ALL PUBLIC PAGES
index.html
players.html
teams.html
members.html
archive.html
and any other public HTML page.

IMPORTANT
- Do not add the line more than once on a page.
- Do not place the tracking line inside firebase.js or app.js.
- Do not put it only on index.html; each page needs the loader.
- This package does not modify Firebase, scoring, authentication, or Firestore.
- The package is prepared but has NOT been deployed to GitHub.
- The Analytics dashboard may take some time to show incoming data.
