# Group tours: design and implementation status

Last reviewed: 2026-10-20. A tour can be visited alone or as a group (a class,
friends, a guided visit). Related: [tour navigation](tour-navigation.md),
[tour quiz](tour-quiz.md).

## Agreed behavior

- **Start:** the tour's start page (`/[lng]/museum/{museumId}/navigation/tour/{id}`) offers "Start Tour"
  (alone) and "Start with a group" only when the visitor can read all paid stops
  or edit the tour. The group's creator is its **host** and gives a name shown
  to the group. `/api/rooms` independently checks the host's purchase access
  before creating a room; the waiting room rechecks it before offering the host
  the start action, with a link back to review access if it is no longer available.
- **Join:** the group's name or code, typed on the navigator home or the tour's
  start page, a shared link, or a QR code (the in-tour scanner accepts room links).
  The host may name the group in "Start with a group" ("Fenice rossa", the course
  specification's mnemonic name): the room's code is that name normalized
  (`normalizeRoomCode`: letters and digits, upper case, so "fenice rossa" and
  "Fenice-Rossa" are the same room), `RoomMetadata.groupName` keeps it as typed for
  the waiting room, and a name another open group uses is refused (409). Left
  empty, the server draws a 6-character code (no 0/O/1/I).
  All open `/[lng]/room/{code}`, which asks for a name (remembered on the device only).
- **Waiting room:** the code in large type, "Share link" (system share sheet, copy as
  fallback), "Show QR code" (both language-free, `/room/CODE`: each guest joins, and
  then follows the host, in their own language), and the live list of who has arrived. The host presses
  "Start the tour" whenever ready; people can still join afterwards and land where the
  group is.
- **Private class visits:** a tour and its contents can be private
  (`visibility`, `src/features/permissions/lib/visibility.ts`): only the author can read them. Joining a
  room (`/api/rooms/token`) also sets the httpOnly `aa-group-tour` cookie, a JWT
  signed with `LIVEKIT_API_SECRET` naming the room's tour, valid 4 hours: the
  `tours`/`contents` read access lets its holder read that tour and its contents
  (guests have no account). It stays valid for those 4 hours after the host
  ends the group: the guests have already read those contents, and revoking it
  would cost a LiveKit lookup on every read (accepted, 2026-12-10). Reading a tour alone does not authorize starting its
  paid stops: `/api/rooms` also checks purchase access as the host, and reads the tour
  ignoring the cookie (`IGNORE_GROUP_COOKIE`): the cookie lets guests follow, never open a room.
- **Who asked what:** a guest's reading requests at a stop ("Tell me more",
  curiosities, story, another wording level, shorter, for children) are read from
  their own modal URL by `GroupSync` and published in their `requests` attribute
  (`src/features/group-tours/lib/group-requests.ts`, once per kind and stop). The host's group panel
  lists them per guest and stop (`GroupRequests`); guests read a note that the
  host sees what they ask for. Only the host receives them (see below).
- **During the tour, guests follow the host.** Shared: the step, position (`at`),
  destination (`to`/`service`/`exit`) and the open modal. Personal: language,
  wheelchair route, reading options (`level`, `seconds`, `audience`, `age`), "Tell me more"
  (`more`), GPS estimate. Guests have no step selection, destinations, "go to"
  commands, scanner or position buttons; their voice/search commands are limited to
  reading and wheelchair routing.
- **Modals:** the host opening a modal opens it for everyone; it closes for guests
  when the host closes it (no close button, Escape or outside click for guests). Guests
  see "{host} will continue when ready" and can always "Leave the group".
- **Group panel:** a pill with the head count beside the tour title opens who is here;
  the host can invite and "End the group tour" (closes it for everyone), guests can leave.
- **Quiz:** the host leads everyone into it. Guests take the normal quiz; the host
  instead sees each guest's progress, ends the quiz when ready (unfinished guests hand
  in what they answered; one who answered nothing, or arrived after the end, hands in
  nothing and reads "The quiz is over", so no empty attempt counts in the tour's
  statistics). **Scores are optional:** "See everyone's quiz results" in
  "Start with a group" (off by default). When on, the join page tells guests and the
  host sees each score with a link to the answers; when off, guests never share their
  result and the board only says who has finished.
- **Host drops out:** guests stay where they are and see that the host is not
  connected; reopening the app on the host's device makes it host again.
- **Same group in two tabs:** both tabs of one browser are the same participant,
  and LiveKit keeps only the newest connection. The older tab says "The group is
  open in another tab" with "Use this tab", which takes the group back (and sends
  the other tab the same notice). It never reconnects by itself: two tabs would
  evict each other forever.

## How it works

The conversational audio guide of the content modals is personal, also in a
group: each participant gets their own 1:1 room with the agent
([tour navigation → Audio guide](tour-navigation.md#audio-guide-conversational-2026-12)),
and the group room's tokens keep `canPublish: false`.

One LiveKit room per group, named `<code>-<random>`: the code is what people type,
the suffix makes each group a room of its own. A token names its group's room, so
once the group ends it can't join a later group that reuses the name (as a guest or
as the host), and the room LiveKit revives for it on connect carries no metadata, so
it holds no group and does not block the name (`findGroupRoom` lists rooms by the
code's prefix and ignores rooms without our metadata). Nothing about rooms is stored
in Payload.

| Piece        | Where                                                                                               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------ | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shared rules | `src/features/group-tours/lib/group.ts`                                                             | Code format, name schema (zod, shared by forms and API), `groupLocation` (what the host shares), `followHref` (where a guest goes). Unit-tested in `tests/int/group.int.spec.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Server       | `src/features/group-tours/lib/group-room.ts`                                                        | `RoomServiceClient`: create (metadata: tour, host name, SHA-256 of the host key), find, delete; `AccessToken` per participant.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| API          | `src/app/api/rooms/`                                                                                | `POST /api/rooms` opens a room → `{ code, hostKey }`; `POST /api/rooms/token` is LiveKit's standard token endpoint (`TokenSource.endpoint`) with `X-Host-Key` / `X-Guest-Id` headers; `GET`/`DELETE /api/rooms/{code}` check and end.                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Connection   | `src/features/group-tours/components/GroupProvider.tsx`, `GroupConnection.tsx`, `GroupRoom.tsx`     | `GroupProvider` is mounted once in the frontend layout and imports nothing from LiveKit: membership in localStorage (`aa-group`), the host's attributes and the room settings (`useGroupSettings`). Only once this device is in a group it loads `GroupConnection` (`next/dynamic`, beside the page so nothing remounts), which creates and connects the `Room` and runs `GroupSync` (publishes / follows the host's location). Components that use `@livekit/components-react` hooks (`useParticipants`, `useRemoteParticipant`, `useConnectionState`, …) wrap themselves in `GroupRoom`, which provides LiveKit's `RoomContext`. Keeps `livekit-client` out of every page's bundle for visitors touring alone. |
| UI           | `src/components/group/`                                                                             | `JoinGroupForm`, `StartGroupButton`, `GroupNameForm` (`@mantine/form` + the zod schema), `GroupMembers`, `ShareGroup` (QR via `@gfazioli/mantine-qr-code`), `GroupBadge` (lazy-loads `GroupBadgePanel` when in a group), `use-group-exit` (`@mantine/modals` confirms).                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Pages        | `room/[code]/`                                                                                      | Join form, waiting room, "group has ended".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Guest limits | `NavigationModal`, `navigation-commands.ts`, `TourProgress`, `StepModal`, `NavigationObjectActions` | Each reads `useIsGroupGuest()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Quiz         | `tour/[id]/quiz/group-quiz.ts`, `GroupQuizBoard.tsx`                                                | Guest progress and result token as attributes; host board; `groupQuizScores` Server Function reads scores by token.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

Live state is LiveKit **participant attributes**, delivered to late joiners too:

- host: `path` (the shared location, e.g. `/museum/5/navigation/tour/42/3/content/7?at=9`),
  `quiz` (`ended`); published only while it belongs to the group's tour
  (`isTourLocation`: the museum-owned map, the quiz, or an old `/tour/42/navigation/…`
  URL, which redirects 308 to the museum one, so a guest following it still lands right);
- guest: `quizAnswered`, `quizTotal`, then `quizDone`.

Attributes reach every participant, so what only the host may see goes to the host
alone (`HOST_ONLY_KEYS` in `src/features/group-tours/lib/group.ts`): a guest's quiz result token (results
shared) and its reading requests. GroupSync sends them as a data message addressed to
`host` on the `aa-host-only` topic, again whenever the host connects, and the host's
device keeps them per sender (`src/features/group-tours/lib/host-inbox.ts`; LiveKit sets the
sender, so a guest only fills its own entry).

Room metadata (set by the server, readable by everyone in the room through
`useRoomInfo`): tour id, host name, `showResults`, and a SHA-256 of the host key.

Attributes belong to a connection, so the ones that must survive a reload (`quiz`,
quiz progress and result) go through `publish` (GroupProvider): it keeps them in the
stored membership, and GroupSync sends them again on every connect.

Guests trust only the participant whose identity is `host`, which only a token minted
with the right host key gets. A guest's identity is a hash of its device's secret id
(`X-Guest-Id`), never the id: everyone sees the identities, and the id is what asks
for a token. Tokens grant attribute updates and data messages only, never audio or
video publishing.

## Running it

- Local: `pnpm services:start` starts LiveKit along with MongoDB (the `livekit` service of
  `my-agent/compose.livekit.yaml`, included by `docker-compose.yml`; dev keys
  `devkey`/`secret`, `LIVEKIT_URL=ws://localhost:7880`). The server is started with
  `--node-ip 127.0.0.1`; without it rooms stay "connecting" because the browser can't
  reach the container's IP. The group e2e tests check the server first
  (`tests/helpers/livekit.ts`) and fail at once when it is down.
- Production: a LiveKit Cloud project; set `LIVEKIT_URL` (`wss://…`), `LIVEKIT_API_KEY`
  and `LIVEKIT_API_SECRET`. An HTTPS site can't open `ws://`. A room created there is
  not in the list of rooms at once, unlike on the local server: `createGroupRoom` waits
  for it before giving the code out.

## Verification status

Last reviewed 2026-10-20.

- **Unit** (`tests/int/`): `group.int.spec.ts` (code format, shared and personal URL
  params) and `rooms-api.int.spec.ts` (host token only with the host key, guest token
  otherwise, ended/invalid rooms, only the host key ends a room; LiveKit faked).
- **Storybook** (`Group/*` and DirectionsBar `TourCompletedWithQuiz`): member list,
  join form (code typed in lower case opens `/en/room/AB3X9K`), name form (trim,
  empty-name error), "Start with a group" (sends the results choice, server error).
  Components that need a live room (`GroupBadge`, the waiting room, the board) are
  covered by the e2e tests instead.
- **E2E** (`tests/e2e/group-tour.e2e.spec.ts`, two or three browsers on the seeded
  fixture; the seed adds a 2-question quiz; needs the local LiveKit server and
  `PLAYWRIGHT_USE_RUNNING_SERVER=true`):
  1. results on: create, join by code from the navigator, notice on the join page,
     live member list, start, follow, locked guest modal (no close, Escape ignored),
     free reading, host closes, group quiz, end quiz, scores, end the group;
  2. results off with a late Italian guest: lands straight in the open modal in
     Italian, keeps `mobility=wheelchair` while following, host reload (guests stay,
     then follow again), private board ("Finished", no score), guest reload keeps
     "Finished", host reload keeps the quiz ended, end from the board;
  3. leaving mid-tour (the guest gets solo controls back), joining a second group while
     in one (warning), leaving from the waiting room, ending from the waiting room and
     from the map panel, ended and mistyped codes;
  4. the quiz alone (no group) through to its result page.
- **Manual only:** the scanner opening a room link (needs a camera); LiveKit Cloud
  (`wss://`) from the uni HTTPS deployment, which needs the project's keys.
- Fixed while testing: the tour start page crashed (`StartTourButton` passed a function
  to a client component); quiz pages 404'd for visitors (questions are not readable by
  them, so `quiz.server.ts` reads with `overrideAccess`); submitting a quiz could
  bounce back to question 1 (the URL clamp ran after the saved answers were cleared).

## Planned family visits (2026-11-06)

A planned family can start a group directly from its preview. Each device chooses
Adult or one planned age; only that age list is sent to the join UI. Host profile
and wheelchair routing reach the waiting room, while invitation links stay
profile-free. Starting/following keeps each reader's `age` and `audience` on the
shared work. Same-modal duration choices use `seconds` (legacy `minutes` remains
accepted). See [Planned visits](planned-visits.md) for the three-device e2e proof
and its explicit model-provider boundary.

## Connection recovery (2026-11-07)

Initial token or connection failures now retry with a 1–5 second backoff while
membership remains active. This also applies when a host reloads. Only an
explicit missing/ended-room response (404/410) clears membership; transient 5xx
or rate limits do not turn an open room into an ended group. Leaving, switching
rooms and unmounting cancel retry waits and disconnect through LiveKit's
sequential connect/disconnect hook. Established-connection recovery remains
LiveKit's responsibility.

The reload E2E case injects one token-endpoint 503, then requires the guest to
follow the reconnected host again. Group specs close their manually created
browser contexts after every case. `E2E_SOFTWARE_WEBGL=true` limits animation
scheduling for their simultaneous software-rendered maps in cloud tests; it
changes neither app code nor a production performance claim.

Ending a group now requires a successful DELETE response before clearing local
membership or navigating home. A failed request preserves the host connection
and shows a localized retry message. This corrects the earlier false success
where the host left even though the LiveKit room still existed. The focused
provider test uses MSW to refuse the first authorized DELETE and accept a retry;
it verifies that membership survives the failure. The end-to-end cases also
observe the exact room's DELETE and verify that its public status becomes 404,
instead of inferring deletion solely from the host leaving the page.

Final group rerun: all three multi-browser scenarios passed on the local
production build and real LiveKit. This includes injected initial-token 503,
injected DELETE 503 followed by authorized retry, private results, reload,
leaving/switching rooms and ended codes. End assertions require HTTP 204 and
then a real 404 lookup for the same room. Evidence:
`/tmp/artaround-e2e-group-final.log`. No real speech provider or phone sensor
acceptance is implied by these deterministic regression checks.
