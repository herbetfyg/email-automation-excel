const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');

/**
 * Creates and connects an ImapFlow client.
 * 
 * @param {Object} config - Configuration settings.
 * @returns {ImapFlow} Connected client.
 */
function createImapClient(config) {
  return new ImapFlow({
    host: config.host,
    port: parseInt(config.port, 10) || 993,
    secure: config.secure !== 'false', // Default to true if not explicitly false
    auth: {
      user: config.user,
      pass: config.password
    },
    logger: false, // Turn off verbose logs to avoid spamming the console
    tls: {
      rejectUnauthorized: true // Secure by default
    }
  });
}

/**
 * Tests connection to the IMAP server.
 * 
 * @param {Object} config - Configuration settings.
 * @returns {Promise<boolean>} True if connection succeeded.
 */
async function testConnection(config) {
  const client = createImapClient(config);
  try {
    console.log(`Connecting to IMAP host: ${config.host}...`);
    await client.connect();
    console.log('IMAP connection established successfully!');
    await client.logout();
    return true;
  } catch (error) {
    console.error(`IMAP connection failed: ${error.message}`);
    if (error.message.includes('authentication failed') || error.message.includes('LOGIN')) {
      console.error('Tip: Check your email and password. If 2FA is active, you must use an App Password.');
    }
    return false;
  }
}

/**
 * Fetches unseen emails matching the subject filter.
 * 
 * @param {Object} config - Configuration settings.
 * @param {ImapFlow} client - An active ImapFlow client.
 * @returns {Promise<Array<Object>>} List of parsed email objects.
 */
async function fetchUnreadEmails(config, client) {
  const folder = config.folder || 'INBOX';
  const emails = [];

  // Lock mailbox to prevent concurrent modifications
  const lock = await client.getMailboxLock(folder);
  try {
    console.log(`Searching for unread emails in folder: ${folder}...`);
    
    // Construct search query
    const searchQuery = { seen: false };
    const maxDaysBack = parseInt(config.maxDaysBack, 10);
    let cutoffDate = null;
    
    if (!isNaN(maxDaysBack) && maxDaysBack > 0) {
      cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - maxDaysBack);
      cutoffDate.setHours(0, 0, 0, 0);
      searchQuery.since = cutoffDate;
      console.log(`Applying date cutoff: emails must be sent since ${cutoffDate.toDateString()}`);
    }

    // Find UIDs of unseen emails matching date criteria
    const uids = await client.search(searchQuery);
    
    if (uids.length === 0) {
      console.log('No unread emails found.');
      return [];
    }

    console.log(`Found ${uids.length} unread email(s). Fetching headers...`);

    // Fetch and parse raw emails
    for await (const msg of client.fetch(uids, { envelope: true, source: true })) {
      // Double check date filter client-side to ensure strict cutoff enforcement
      if (cutoffDate) {
        const emailDate = msg.envelope.date ? new Date(msg.envelope.date) : new Date();
        if (emailDate < cutoffDate) {
          console.log(`Skipping Email UID: ${msg.uid} - Date ${emailDate.toDateString()} is older than cutoff.`);
          continue;
        }
      }
      const subject = msg.envelope.subject || '';
      const subjectFilter = config.subjectFilter || '';
      
      // Perform subject filter check if configured
      if (subjectFilter && !subject.toLowerCase().includes(subjectFilter.toLowerCase())) {
        console.log(`Skipping Email UID: ${msg.uid} - Subject "${subject}" does not match filter "${subjectFilter}"`);
        continue;
      }

      // Perform sender filter check if configured
      const fromAddresses = msg.envelope.from || [];
      const senderAddress = fromAddresses[0] ? fromAddresses[0].address : '';
      const senderFilter = config.senderFilter || '';
      
      if (senderFilter) {
        const allowedSenders = senderFilter.split(';').map(s => s.trim().toLowerCase());
        const senderMatches = fromAddresses.some(f => f.address && allowedSenders.includes(f.address.toLowerCase()));
        if (!senderMatches) {
          console.log(`Skipping Email UID: ${msg.uid} - Sender "${senderAddress}" does not match sender filter.`);
          continue;
        }
      }

      console.log(`Processing Email UID: ${msg.uid} - Subject: "${subject}"`);
      
      // Parse email source using mailparser
      let bodyText = '';
      try {
        const parsed = await simpleParser(msg.source);
        bodyText = parsed.text || parsed.textAsHtml || '';
      } catch (parseError) {
        console.error(`Failed to parse raw content of email UID: ${msg.uid}: ${parseError.message}`);
      }

      emails.push({
        uid: msg.uid,
        subject: subject,
        date: msg.envelope.date || new Date(),
        messageId: msg.envelope.messageId || `uid-${msg.uid}`,
        body: bodyText
      });
    }
  } finally {
    // Crucial: always release lock to prevent deadlocks
    lock.release();
  }

  return emails;
}

/**
 * Marks a list of email UIDs as read (Seen).
 * 
 * @param {Object} config - Configuration settings.
 * @param {ImapFlow} client - An active ImapFlow client.
 * @param {Array<number>} uids - List of email UIDs to mark as read.
 */
async function markEmailsAsRead(config, client, uids) {
  if (!uids || uids.length === 0) return;
  const folder = config.folder || 'INBOX';
  
  const lock = await client.getMailboxLock(folder);
  try {
    console.log(`Marking emails [${uids.join(', ')}] as read...`);
    await client.messageFlagsAdd(uids, ['\\Seen'], { useUid: true });
    console.log('Successfully marked as read.');
  } catch (error) {
    console.error(`Failed to mark emails as read: ${error.message}`);
  } finally {
    lock.release();
  }
}

module.exports = {
  createImapClient,
  testConnection,
  fetchUnreadEmails,
  markEmailsAsRead
};
