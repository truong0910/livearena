# Sự kiện và action

Schema chuẩn nằm ở `packages/shared/src/events.ts` và `actions.ts` (zod). Mọi sự kiện có `id`, `ts` (epoch ms) và `source` (`tiktok` | `simulator`).

## LiveEvent

### chat

```json
{
  "type": "chat",
  "id": "tt:7400000000000000001",
  "ts": 1731990000123,
  "source": "tiktok",
  "user": {
    "id": "6800000000000000001",
    "uniqueId": "meo.map",
    "nickname": "Mèo Mập",
    "avatarUrl": "https://p16-sign-va.tiktokcdn.com/avatar/abc~100x100.webp",
    "isFollower": true,
    "isModerator": false,
    "isSubscriber": false
  },
  "text": "!nhay đi mọi người"
}
```

### gift

`diamonds` = giá 1 quà × `count`. Với quà combo, chỉ có MỘT event khi combo kết thúc.

```json
{
  "type": "gift",
  "id": "tt:7400000000000000104",
  "ts": 1731990002900,
  "source": "tiktok",
  "user": { "id": "6800000000000000002", "uniqueId": "banh.bao", "nickname": "Bánh Bao" },
  "giftId": 5655,
  "giftName": "Rose",
  "diamonds": 5,
  "count": 5,
  "imageUrl": "https://p16-webcast.tiktokcdn.com/img/maliva/webcast-va/rose.png~tplv-obj.webp"
}
```

### like

Đã gộp theo người xem trong 1 giây.

```json
{
  "type": "like",
  "id": "tt:7400000000000000301",
  "ts": 1731990004000,
  "source": "tiktok",
  "user": { "id": "6800000000000000004", "uniqueId": "cun.con", "nickname": "Cún Con" },
  "count": 15,
  "totalLikes": 12345
}
```

### follow / share / member

```json
{
  "type": "follow",
  "id": "tt:7400000000000000401",
  "ts": 1731990005000,
  "source": "tiktok",
  "user": { "id": "6800000000000000005", "uniqueId": "gau.truc", "nickname": "Gấu Trúc" }
}
```

`share` và `member` (vào phòng) có cùng dạng.

### roomStats

```json
{
  "type": "roomStats",
  "id": "tt:7400000000000000601",
  "ts": 1731990007000,
  "source": "tiktok",
  "viewerCount": 1532
}
```

### streamEnd

```json
{ "type": "streamEnd", "id": "end:1731990999000", "ts": 1731990999000, "source": "tiktok" }
```

## Ánh xạ từ tiktok-live-connector 2.5.0

| LiveEvent      | Sự kiện thư viện                               | Trường gốc dùng                                                                                   |
| -------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| chat           | `chat`                                         | `content`, `user`, `userIdentity`, `common.msgId`, `common.createTime`                            |
| gift           | `gift`                                         | `giftId`, `repeatCount`, `repeatEnd`, `groupId`, `gift.{name, diamondCount, type, image.urlList}` |
| like           | `like`                                         | `count`, `total`                                                                                  |
| follow / share | `follow` / `share` (thư viện tách từ `social`) | `user`                                                                                            |
| member         | `member`                                       | `user`                                                                                            |
| roomStats      | `roomUser`                                     | `total` (dự phòng `totalUser`)                                                                    |
| streamEnd      | `streamEnd`                                    | —                                                                                                 |

Người dùng: `id` = `user.id` (id số, dự phòng `displayId`), `uniqueId` = `user.displayId`, `avatarUrl` = URL https đầu tiên trong `user.avatarThumb.urlList`, cờ follower/moderator/subscriber từ `userIdentity.is*OfAnchor`.

`id` của sự kiện = `tt:<common.msgId>`; nếu thiếu msgId thì dùng hash SHA-1 của (loại, user, thời điểm, nội dung). Dedupe loại id trùng trong 30 giây.

### Kết luận về combo quà (đã kiểm tra trên mã của bản 2.5.0)

- Quà có thể combo: `gift.type === 1`. Trong lúc người xem bấm liên tục, thư viện phát nhiều sự kiện `gift` với `repeatEnd = 0` và `repeatCount` tăng dần; khi kết thúc có thêm một sự kiện với `repeatEnd ≠ 0` mang `repeatCount` cuối cùng. Kể cả quà combo chỉ gửi 1 lần cũng nhận 2 sự kiện.
- Quà không combo (`type ≠ 1`): phát ngay, một sự kiện.
- Khóa combo: `userId:giftId:groupId`.
- LiveArena giữ cập nhật có `repeatCount` lớn nhất và chỉ phát khi gặp `repeatEnd ≠ 0`. Nếu sau 10 giây không có tin kết thúc thì tự phát, và bỏ qua tin kết thúc đến muộn.

## GameAction (server → overlay)

| type         | Payload                                                                        | Sinh ra bởi                              |
| ------------ | ------------------------------------------------------------------------------ | ---------------------------------------- |
| `joinFloor`  | `{ user }`                                                                     | Luật                                     |
| `leaveFloor` | `{ userId }`                                                                   | RoomState (đầy sàn hoặc không tương tác) |
| `dance`      | `{ user, style: spin\|jump\|wave\|shuffle, seconds }`                          | Luật                                     |
| `addEnergy`  | `{ amount }`                                                                   | Luật (RoomState đổi thành `energy`)      |
| `energy`     | `{ value, max }`                                                               | RoomState                                |
| `boom`       | `{ seconds }`                                                                  | RoomState khi năng lượng đầy             |
| `firework`   | `{ user, diamonds, scale }` (scale 1–5 = 1 + log10(kim cương))                 | Luật                                     |
| `spotlight`  | `{ user, seconds, giftName }`                                                  | Luật                                     |
| `badge`      | `{ user, badge: "fan" }`                                                       | Luật (gửi một lần mỗi người)             |
| `top`        | `{ entries: [{ user, diamonds }] }`                                            | Hub, khi top 3 phiên đổi                 |
| `alert`      | `{ kind: gift\|follow\|share, user, giftName?, count?, diamonds?, imageUrl? }` | Luật (overlay Thông báo)                 |
| `chat`       | `{ user, text }`                                                               | Luật (bình luận bay)                     |

Ví dụ:

```json
{
  "v": 1,
  "kind": "action",
  "payload": {
    "type": "firework",
    "diamonds": 1000,
    "scale": 4,
    "user": { "id": "sim_15", "uniqueId": "sim.user15", "nickname": "Xoài Non" }
  }
}
```

### Action cho game có điểm / đội / vòng quay

| type       | Payload                                                      | Sinh ra bởi                         |
| ---------- | ------------------------------------------------------------ | ----------------------------------- |
| `joinTeam` | `{ user, team: red\|blue }`                                  | Luật, hoặc RoomState khi tự xếp đội |
| `addScore` | `{ user, points }`                                           | Luật (RoomState đổi thành `score`)  |
| `score`    | `{ user, points, total, team?, teamScores: { red, blue } }`  | RoomState                           |
| `roundWin` | `{ team? }` (game đội) hoặc `{ user? }` (game cá nhân)       | RoomState khi đạt `round.target`    |
| `spin`     | `{ user, prizes: string[], index }` (ô trúng do server chọn) | Luật                                |

Luật tương ứng: `{ "action": "joinTeam", "team": "red" }`, `{ "action": "addScore", "points": 5, "per": "diamond" }` (`per`: `event` \| `count` \| `diamond`), `{ "action": "spin", "prizes": ["Hát 1 bài", "Chống đẩy 10 cái"] }`.

## Luật (RuleSet)

```json
[
  { "enabled": true, "when": { "type": "chat" }, "do": { "action": "joinFloor" }, "cooldownSec": 0 },
  {
    "enabled": true,
    "when": { "type": "chat", "textMatches": "^!nhay" },
    "do": { "action": "dance", "style": "random" },
    "cooldownSec": 3
  },
  {
    "enabled": true,
    "when": { "type": "like" },
    "do": { "action": "addEnergy", "amountPerLike": 1 },
    "cooldownSec": 0
  },
  {
    "enabled": true,
    "when": { "type": "gift", "minDiamonds": 1 },
    "do": { "action": "firework", "scaleByDiamonds": true },
    "cooldownSec": 0
  },
  {
    "enabled": true,
    "when": { "type": "gift", "minDiamonds": 99 },
    "do": { "action": "spotlight", "seconds": 5 },
    "cooldownSec": 0
  },
  {
    "enabled": true,
    "when": { "type": "follow" },
    "do": { "action": "badge", "badge": "fan" },
    "cooldownSec": 0
  }
]
```

Điều kiện `when`: `type` (bắt buộc), `textMatches` (regex, không phân biệt hoa thường, chỉ cho chat), `giftName` (so khớp không phân biệt hoa thường), `minDiamonds`. `cooldownSec` tính riêng cho từng người xem.
