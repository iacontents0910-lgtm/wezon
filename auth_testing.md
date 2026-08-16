# Auth-Gated App Testing Playbook (Emergent Google Auth + JWT)

## Step 1: Create Test User & Session (Google-style session)
```
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  role: 'customer',
  points: 0,
  created_at: new Date()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

## Step 2: Test Backend API
```
curl -X GET "$URL/api/auth/me" -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```

## Step 3: Browser Testing
Set cookie `session_token` (httpOnly, secure, sameSite None) then navigate.

## JWT Auth
- Register: POST /api/auth/register {name,email,password}
- Login: POST /api/auth/login {email,password} -> {token}
- Use `Authorization: Bearer <token>` for both JWT and Google session tokens.

## Checklist
- User doc has user_id (custom UUID)
- Session user_id matches user.user_id
- Queries use {"_id": 0}
- Callback detection uses useLocation().hash
