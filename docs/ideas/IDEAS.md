# Ideas backlog
(Copy the template per idea. Do not build ideas mid-version. Bring this list to Claude at the end of a version.)

## <Idea name>
- What it is (2 sentences):
- Who uses it and when:
- Which existing feature does it touch:
- Needs new infra? (maps, push notifications, background jobs, mobile app):
- Privacy or safety concerns:
- My excitement (1-5):

## Trip mode (live location)
- What it is: a group starts a trip session; members opt in to share live location on a map for a set time; the group sees each other and a shared itinerary channel.
- Touches: servers/channels, presence, sockets, notifications.
- Needs new infra: map tiles + geocoding provider, Redis GEO with TTL, a location socket topic, a time-boxed session model.
- Privacy: opt-in per session, visible only to session members, auto-expiry, explicit stop, no location history by default.
- My excitement: 
