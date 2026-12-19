import { useAuth } from '../auth/auth-context';
import { Button } from '../components/Button';
import './ProfilePage.css';

/** Authenticated user profile with a logout action. */
export function ProfilePage() {
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <div className="cg-profile">
      {user.photoUrl && (
        <img className="cg-profile__avatar" src={user.photoUrl} alt="" />
      )}
      <h1>{user.name}</h1>
      <p className="cg-profile__email">{user.email}</p>
      <Button variant="secondary" onClick={() => void logout()}>
        Cerrar sesión
      </Button>
    </div>
  );
}
