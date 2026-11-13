/**
 * Optional: sends sender, subject and time (never the message text) of labeled Gmail
 * messages to your tracker, so they show up on the Email tab.
 *
 * Setup: script.google.com > New project > paste this > fill in URL and TOKEN >
 * run pushNew once and approve > Triggers > add pushNew, time-driven, every 5 minutes.
 * In Gmail, create a label named "to-track" and apply it to the emails you want counted
 * (a filter can do this automatically).
 */
const URL = 'https://YOUR-APP.YOUR-SUBDOMAIN.workers.dev/api/inbound';
const TOKEN = 'PASTE_YOUR_INBOUND_TOKEN';

function pushNew() {
  const sent = GmailApp.getUserLabelByName('tracked-sent') || GmailApp.createLabel('tracked-sent');
  GmailApp.search('label:to-track -label:tracked-sent', 0, 30).forEach((thread) => {
    const msgs = thread.getMessages();
    const m = msgs[msgs.length - 1];
    const res = UrlFetchApp.fetch(URL, {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-inbound-token': TOKEN },
      payload: JSON.stringify({ From: m.getFrom(), Subject: m.getSubject(), Date: m.getDate().toISOString(), MessageID: m.getId() }),
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() === 200) thread.addLabel(sent);
  });
}
