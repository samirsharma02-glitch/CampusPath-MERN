import React, { useRef, useState } from 'react';

const memberId = (member) => String(member?._id || member?.id || '');
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'M';
const relativeTime = (value) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d`;
  return new Date(value).toLocaleDateString();
};

function findConnection(connections, personId) {
  return connections.find((connection) => (
    memberId(connection.requester) === personId || memberId(connection.recipient) === personId
  ));
}

function Avatar({ name, large = false }) {
  return <span className={`social-avatar${large ? ' social-avatar-large' : ''}`}>{initials(name)}</span>;
}

function ConnectionActions({ user, person, connection, onConnect, onConnectionAction, compact = false }) {
  const userId = memberId(user);
  const incoming = connection?.status === 'PENDING' && memberId(connection.recipient) === userId;
  const outgoing = connection?.status === 'PENDING' && memberId(connection.requester) === userId;
  if (connection?.status === 'ACCEPTED') {
    return <button className="social-action social-action-muted" onClick={() => onConnectionAction(connection._id, 'remove')}>Connected · Remove</button>;
  }
  if (incoming) {
    return (
      <div className="social-action-group">
        <button className="social-action" onClick={() => onConnectionAction(connection._id, 'accept')}>Accept</button>
        {!compact && <button className="social-action social-action-muted" onClick={() => onConnectionAction(connection._id, 'ignore')}>Ignore</button>}
      </div>
    );
  }
  if (outgoing) {
    return <button className="social-action social-action-muted" onClick={() => onConnectionAction(connection._id, 'cancel')}>Requested · Cancel</button>;
  }
  return <button className="social-action" onClick={() => onConnect(person._id)}>Connect</button>;
}

function PersonCard({ user, person, connection, onConnect, onConnectionAction, compact = false }) {
  return (
    <article className={`person-card${compact ? ' person-card-compact' : ''}`}>
      <Avatar name={person.name} />
      <div className="person-card-copy">
        <strong>{person.name}</strong>
        <span>{person.headline || person.department || (person.role === 'COMPANY' ? 'Employer' : 'Campus member')}</span>
        {person.location && <small>{person.location}</small>}
      </div>
      <ConnectionActions user={user} person={person} connection={connection} onConnect={onConnect} onConnectionAction={onConnectionAction} compact={compact} />
    </article>
  );
}

function ProfileSummary({ user, connectionCount, onOpenProfile }) {
  const profileFields = [user.headline, user.bio, user.location, user.skills?.length].filter(Boolean).length;
  const completion = Math.round((profileFields / 4) * 100);
  return (
    <section className="social-card profile-summary-card">
      <div className="profile-cover" />
      <Avatar name={user.name} large />
      <div className="profile-summary-copy">
        <h2>{user.name}</h2>
        <p>{user.headline || user.department || (user.role === 'COMPANY' ? 'Employer on CampusPath' : 'CampusPath member')}</p>
        {user.location && <small>{user.location}</small>}
      </div>
      <div className="profile-summary-stats">
        <span>Connections</span><strong>{connectionCount}</strong>
      </div>
      {user.department && <div className="profile-summary-detail"><span>Department</span><strong>{user.department}</strong></div>}
      <div className="profile-progress-copy"><span>Profile strength</span><strong>{completion}%</strong></div>
      <div className="profile-progress"><span style={{ width: `${completion}%` }} /></div>
      <button className="social-text-action" onClick={onOpenProfile}>Complete your profile <span>→</span></button>
    </section>
  );
}

function PostComposer({ user, canPost, onCreatePost, textareaRef }) {
  const [content, setContent] = useState('');
  const [posting, setPosting] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!canPost || !content.trim() || posting) return;
    setPosting(true);
    try {
      if (await onCreatePost(content.trim())) setContent('');
    } finally {
      setPosting(false);
    }
  };
  return (
    <form className="social-card post-composer" onSubmit={submit}>
      <div className="composer-row"><Avatar name={user.name} /><label className="visually-hidden" htmlFor="post-content">Write a post</label><textarea ref={textareaRef} id="post-content" value={content} maxLength={5000} disabled={!canPost} onChange={(event) => setContent(event.target.value)} placeholder={canPost ? 'Share an update, milestone, or idea with your campus community…' : 'Posting unlocks after your company account is approved.'} /></div>
      <div className="composer-footer"><span>{canPost ? `${content.length}/5,000 characters · Posts are visible to signed-in campus members` : 'Your company account needs administrator approval before posting.'}</span><button className="social-action" disabled={!canPost || posting || !content.trim()}>{posting ? 'Posting…' : 'Share post'}</button></div>
    </form>
  );
}

function FeedPost({ post, user, busy, onToggleLike, onAddComment }) {
  const [comment, setComment] = useState('');
  const [showComments, setShowComments] = useState(post.comments.length > 0);
  const [sending, setSending] = useState(false);
  const submitComment = async (event) => {
    event.preventDefault();
    if (!comment.trim() || sending) return;
    setSending(true);
    try {
      if (await onAddComment(post._id, comment.trim())) setComment('');
    } finally {
      setSending(false);
    }
  };
  return (
    <article className="social-card feed-post">
      <header className="post-author">
        <Avatar name={post.author?.name} />
        <div><strong>{post.author?.name || 'CampusPath member'}</strong><span>{post.author?.headline || post.author?.department || post.author?.role?.toLowerCase()}</span></div>
        <time dateTime={post.createdAt}>{relativeTime(post.createdAt)}</time>
      </header>
      <p className="post-content">{post.content}</p>
      <div className="post-reaction-summary"><span>{post.likeCount ? `👍 ${post.likeCount}` : 'Be the first to react'}</span><button onClick={() => setShowComments(!showComments)}>{post.comments.length} comments</button></div>
      <div className="post-actions">
        <button className={post.likedByMe ? 'post-action post-action-active' : 'post-action'} disabled={busy} onClick={() => onToggleLike(post)}>{post.likedByMe ? '👍 Liked' : '♡ Like'}</button>
        <button className="post-action" onClick={() => setShowComments(!showComments)}>▤ Comment</button>
      </div>
      {showComments && (
        <div className="post-comments">
          {post.comments.map((item) => (
            <div className="post-comment" key={item._id}>
              <Avatar name={item.author?.name} />
              <div><strong>{item.author?.name || 'CampusPath member'}</strong><p>{item.text}</p><time dateTime={item.createdAt}>{relativeTime(item.createdAt)}</time></div>
            </div>
          ))}
          <form className="comment-composer" onSubmit={submitComment}>
            <Avatar name={user.name} />
            <input value={comment} maxLength={1000} onChange={(event) => setComment(event.target.value)} placeholder="Add a thoughtful comment…" aria-label="Write a comment" />
            <button className="social-text-action" disabled={sending || !comment.trim()}>{sending ? 'Sending…' : 'Post'}</button>
          </form>
        </div>
      )}
    </article>
  );
}

function SuggestionsCard({ user, people, connections, onConnect, onConnectionAction, onOpenNetwork }) {
  const candidates = people.filter((person) => !findConnection(connections, memberId(person))).slice(0, 4);
  return (
    <section className="social-card suggestions-card">
      <div className="social-card-heading"><h2>People you may know</h2><button className="social-text-action" onClick={onOpenNetwork}>See all</button></div>
      {candidates.length ? candidates.map((person) => (
        <PersonCard key={person._id} user={user} person={person} connection={null} onConnect={onConnect} onConnectionAction={onConnectionAction} compact />
      )) : <p className="social-muted">New campus members will appear here.</p>}
    </section>
  );
}

export function FeedPage({ user, posts, network, busy, onCreatePost, onToggleLike, onAddComment, onConnect, onConnectionAction, onOpenProfile, onOpenNetwork, onOpenDrives }) {
  const composerRef = useRef(null);
  const people = network?.people || [];
  const connections = network?.connections || [];
  const connectionCount = connections.filter((connection) => connection.status === 'ACCEPTED').length;
  const canPost = user.role !== 'COMPANY' || user.approved;
  const focusComposer = () => {
    composerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    composerRef.current?.focus({ preventScroll: true });
  };
  return (
    <div className="social-page-layout">
      <aside className="social-left-column">
        <ProfileSummary user={user} connectionCount={connectionCount} onOpenProfile={onOpenProfile} />
        <section className="social-card social-links-card">
          <button onClick={onOpenNetwork}>♙ <span>My network</span><strong>{connectionCount}</strong></button>
          <button onClick={onOpenDrives}>⌕ <span>Explore opportunities</span><span>→</span></button>
        </section>
      </aside>
      <main className="social-feed-column">
        <PostComposer user={user} canPost={canPost} onCreatePost={onCreatePost} textareaRef={composerRef} />
        <div className="feed-sort"><span>Campus community feed</span><i /></div>
        {posts.length ? posts.map((post) => (
          <FeedPost key={post._id} post={post} user={user} busy={busy} onToggleLike={onToggleLike} onAddComment={onAddComment} />
        )) : (
          <div className="social-card feed-empty">
            <span>✦</span>
            <strong>Your campus feed starts here</strong>
            <p>Share a milestone or connect with campus members to get the conversation started.</p>
            <div className="feed-empty-actions">
              {canPost
                ? <button type="button" className="social-action" onClick={focusComposer}>Write your first post</button>
                : <p className="social-muted">Posting unlocks after your company account is approved.</p>}
              <button type="button" className="social-text-action" onClick={onOpenNetwork}>Find campus members →</button>
            </div>
          </div>
        )}
      </main>
      <aside className="social-right-column">
        <SuggestionsCard user={user} people={people} connections={connections} onConnect={onConnect} onConnectionAction={onConnectionAction} onOpenNetwork={onOpenNetwork} />
        <section className="social-card social-tip-card"><strong>Make your profile work for you</strong><p>Add a headline, skills, and a short introduction so other members know what you’re working toward.</p><button className="social-text-action" onClick={onOpenProfile}>Edit profile →</button></section>
        <p className="social-footer-note">CampusPath · A community for learning and opportunity</p>
      </aside>
    </div>
  );
}

export function NetworkPage({ user, network, search = '', onConnect, onConnectionAction }) {
  const people = network?.people || [];
  const connections = network?.connections || [];
  const query = search.trim().toLowerCase();
  const matches = (person) => !query || [person?.name, person?.headline, person?.department, person?.location, person?.role]
    .filter(Boolean).join(' ').toLowerCase().includes(query);
  const userId = memberId(user);
  const incoming = connections.filter((connection) => connection.status === 'PENDING' && memberId(connection.recipient) === userId && matches(connection.requester));
  const outgoing = connections.filter((connection) => connection.status === 'PENDING' && memberId(connection.requester) === userId && matches(connection.recipient));
  const accepted = connections.filter((connection) => {
    const person = memberId(connection.requester) === userId ? connection.recipient : connection.requester;
    return connection.status === 'ACCEPTED' && matches(person);
  });
  const suggestions = people.filter((person) => !findConnection(connections, memberId(person)) && matches(person));
  return (
    <div className="network-page">
      <section className="social-card network-summary">
        <div><span className="eyebrow">YOUR CAMPUS COMMUNITY</span><h2>Grow your network</h2><p>Connect with students and approved employers, share ideas, and discover opportunities together.</p></div>
        <div className="network-summary-count"><strong>{accepted.length}</strong><span>connections</span></div>
      </section>
      {incoming.length > 0 && <section className="social-card network-section"><div className="social-card-heading"><div><h2>Invitations</h2><p>{incoming.length} waiting for your response</p></div></div><div className="people-grid">{incoming.map((connection) => connection.requester && <PersonCard key={connection._id} user={user} person={connection.requester} connection={connection} onConnect={onConnect} onConnectionAction={onConnectionAction} />)}</div></section>}
      {outgoing.length > 0 && <section className="social-card network-section"><div className="social-card-heading"><div><h2>Sent invitations</h2><p>Requests you have sent</p></div></div><div className="people-grid">{outgoing.map((connection) => connection.recipient && <PersonCard key={connection._id} user={user} person={connection.recipient} connection={connection} onConnect={onConnect} onConnectionAction={onConnectionAction} />)}</div></section>}
      <section className="social-card network-section">
        <div className="social-card-heading"><div><h2>People you may know</h2><p>Discover members across your campus community</p></div><span className="sample-count">{suggestions.length} members</span></div>
        {suggestions.length ? <div className="people-grid">{suggestions.map((person) => <PersonCard key={person._id} user={user} person={person} connection={null} onConnect={onConnect} onConnectionAction={onConnectionAction} />)}</div> : <div className="feed-empty"><strong>{query ? 'No members match this search' : 'You’re connected with everyone in the list'}</strong><p>{query ? 'Try another name, role, department, or location.' : 'New campus members will appear here when they join.'}</p></div>}
      </section>
      {accepted.length > 0 && <section className="social-card network-section"><div className="social-card-heading"><div><h2>Your connections</h2><p>Members in your network</p></div></div><div className="people-grid">{accepted.map((connection) => {
        const person = memberId(connection.requester) === memberId(user) ? connection.recipient : connection.requester;
        return person && <PersonCard key={connection._id} user={user} person={person} connection={connection} onConnect={onConnect} onConnectionAction={onConnectionAction} />;
      })}</div></section>}
    </div>
  );
}

export function ProfilePage({ user, busy, onSave, onUploadResume, jobMatches }) {
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const submitResume = async (event) => {
    event.preventDefault();
    const file = event.currentTarget.elements.resume.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('resume', file);
    setUploading(true);
    setUploadError('');
    try {
      await onUploadResume(formData);
    } catch (error) {
      setUploadError(error.message || 'Could not analyze the resume.');
    } finally {
      setUploading(false);
    }
  };
  const completion = [user.headline, user.bio, user.location, user.skills?.length].filter(Boolean).length * 25;
  const submit = async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const profile = {
      headline: values.headline,
      bio: values.bio,
      location: values.location,
      skills: values.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
    };
    setSaving(true);
    try {
      await onSave(profile);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="profile-page-layout">
      <section className="social-card profile-editor-card">
        <span className="eyebrow">YOUR PROFESSIONAL IDENTITY</span>
        <h2>Build your profile</h2>
        <p className="profile-editor-intro">A clear profile helps students and employers understand your experience and goals.</p>
        <div className="profile-editor-preview"><Avatar name={user.name} large /><div><strong>{user.name}</strong><span>{user.headline || user.department || (user.role === 'COMPANY' ? 'Employer' : 'CampusPath member')}</span></div><span className="profile-completion-pill">{completion}% complete</span></div>
        {user.role === 'STUDENT' && (
          <section className="resume-analyzer">
            <div className="resume-score-heading">
              <div><strong>Resume ATS score</strong><small>{user.resumeName ? `Latest: ${user.resumeName}` : 'Upload PDF or TXT to analyze'}</small></div>
              <span className="ats-score">{user.atsScore || 0}<small>/100</small></span>
            </div>
            <form onSubmit={submitResume}>
              <label className="field-label">Resume file<input name="resume" type="file" accept=".pdf,.txt,application/pdf,text/plain" disabled={uploading || busy} required /></label>
              <button className="button button-small button-primary" disabled={uploading || busy}>{uploading ? 'Analyzing…' : user.resumeName ? 'Upload & re-analyze' : 'Upload & analyze'}</button>
            </form>
            {uploadError && <p className="resume-error" role="alert">{uploadError}</p>}
            {user.atsDetails?.sectionsFound?.length > 0 && <p className="resume-section-note">Detected sections: {user.atsDetails.sectionsFound.join(', ')}</p>}
          </section>
        )}
        <form className="profile-editor-form" onSubmit={submit}>
          <label className="field-label">Professional headline<input name="headline" defaultValue={user.headline || ''} maxLength={160} placeholder="e.g. Computer Science student | Aspiring product engineer" /></label>
          <label className="field-label">Location<input name="location" defaultValue={user.location || ''} maxLength={100} placeholder="City, region" /></label>
          <label className="field-label">About<textarea name="bio" defaultValue={user.bio || ''} maxLength={2000} rows="5" placeholder="Share what you’re learning, building, or looking for." /></label>
          <label className="field-label">Skills <span className="field-hint">(comma separated, up to 20)</span><input name="skills" defaultValue={(user.skills || []).join(', ')} maxLength={1000} placeholder="JavaScript, Communication, Data analysis" /></label>
          {user.department && <div className="profile-readonly"><span>Campus department</span><strong>{user.department}</strong></div>}
          <button className="social-action" disabled={busy || saving}>{saving || busy ? 'Saving…' : 'Save profile'}</button>
        </form>
      </section>
      <aside className="profile-side-column">
        {user.role === 'STUDENT' && (
          <section className="social-card job-match-card">
            <div className="social-card-heading"><div><h3>Job matches</h3><p>Ranked against open placement drives</p></div></div>
            {(jobMatches?.matches || []).length ? (jobMatches.matches.map((match) => (
              <article className="job-match-row" key={match._id}>
                <div><strong>{match.title}</strong><small>{match.company}</small></div>
                <span className={match.matchScore >= 70 ? 'match-score match-score-high' : 'match-score'}>{match.matchScore}%</span>
              </article>
            ))) : <p className="social-muted">No open job matches yet. Published drives will appear here.</p>}
          </section>
        )}
        <section className="social-card profile-guidance"><h3>Profile checklist</h3><ul><li className={user.headline ? 'check-complete' : ''}>Add a clear professional headline</li><li className={user.bio ? 'check-complete' : ''}>Write a short introduction</li><li className={user.location ? 'check-complete' : ''}>Add your location</li><li className={user.skills?.length ? 'check-complete' : ''}>List your strongest skills</li></ul><p>Your information is shared only with signed-in CampusPath members.</p></section>
      </aside>
    </div>
  );
}
