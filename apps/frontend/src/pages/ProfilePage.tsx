import { useAuth } from '../auth/auth-context';

/** Authenticated user profile with a logout action. */
export function ProfilePage() {
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <main className="profile">
      {user.photoUrl && (
        <img className="avatar" src={user.photoUrl} alt="" />
      )}
      <h1>{user.name}</h1>
      <p className="email">{user.email}</p>
      <button
        type="button"
        className="logout-button"
        onClick={() => void logout()}
      >
        Cerrar sesión
      </button>
    </main>
  );
}
