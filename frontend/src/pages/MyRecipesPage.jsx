import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Icon from '../components/Icon.jsx';
import RecipeImage from '../components/RecipeImage.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatServings } from '../services/format.js';

const STATUS_LABEL = { PUBLISHED: 'Objavljen', HIDDEN: 'Umaknjen' };

export default function MyRecipesPage() {
  const { request } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [recipes, setRecipes] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(() => location.state?.message ?? null);
  const [selectedRecipe, setSelectedRecipe] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const triggerRef = useRef(null);
  const pendingRef = useRef(false);
  const successRef = useRef(null);

  useEffect(() => {
    if (location.state?.message) {
      navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: null });
    }
  }, [location, navigate]);

  useEffect(() => {
    let active = true;
    request('/recipes/mine')
      .then((res) => active && setRecipes(res.recipes))
      .catch((err) => active && setError(err.message));
    return () => { active = false; };
  }, [request]);

  useEffect(() => {
    if (!selectedRecipe) return;
    const dialog = dialogRef.current;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => { if (dialog.open) dialog.close(); };
  }, [selectedRecipe]);

  useEffect(() => {
    if (success) successRef.current?.focus();
  }, [success]);

  const closeDialog = (restoreFocus = true) => {
    if (pendingRef.current) return;
    if (dialogRef.current?.open) dialogRef.current.close();
    setSelectedRecipe(null);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const confirmDelete = async () => {
    if (!selectedRecipe || pendingRef.current) return;
    pendingRef.current = true;
    setDeleting(true);

    try {
      await request(`/recipes/${selectedRecipe.id}`, { method: 'DELETE' });
      setRecipes((current) => current.filter((recipe) => recipe.id !== selectedRecipe.id));
      setSuccess(`Recept »${selectedRecipe.title}« je izbrisan.`);
      if (dialogRef.current?.open) dialogRef.current.close();
      setSelectedRecipe(null);
    } catch (err) {
      setError(err.status === 404 ? 'Recept ne obstaja več. Seznam lahko znova naložite.' : err.message);
      if (dialogRef.current?.open) dialogRef.current.close();
      setSelectedRecipe(null);
      triggerRef.current?.focus();
    } finally {
      pendingRef.current = false;
      setDeleting(false);
    }
  };

  return (
    <section>
      <div className="page-header">
        <div>
          <p className="eyebrow">Avtorski kotiček</p>
          <h1>Moji recepti</h1>
        </div>
        <Link to="/recepti/nov" className="button"><Icon name="plus" size={18} />Nov recept</Link>
      </div>

      {success && <p className="alert alert-success" role="status" tabIndex={-1} ref={successRef}>{success}</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {!recipes && !error && <p className="muted">Nalaganje …</p>}
      {recipes?.length === 0 && (
        <div className="empty-state">
          <span className="empty-state-icon"><Icon name="pot" size={40} strokeWidth={1.4} /></span>
          <p className="muted">Objavili še niste nobenega recepta.</p>
        </div>
      )}

      {recipes?.length > 0 && (
        <ul className="recipe-table">
          {recipes.map((recipe) => (
            <li key={recipe.id} className="recipe-table-row">
              <RecipeImage recipe={recipe} className="recipe-thumb" />
              <div className="recipe-table-main">
                <Link to={`/recepti/${recipe.id}`} className="recipe-table-title">{recipe.title}</Link>
                <div className="muted">
                  {recipe.category.name} · {recipe.prepMinutes} min · {formatServings(recipe.baseServings)}
                </div>
              </div>
              <span className={`badge badge-${recipe.status.toLowerCase()}`}>{STATUS_LABEL[recipe.status]}</span>
              <div className="recipe-table-actions">
                <Link to={`/recepti/${recipe.id}/uredi`} className="button button-ghost" aria-label={`Uredi ${recipe.title}`}>
                  <Icon name="edit" size={16} />Uredi
                </Link>
                <button type="button" className="button button-ghost button-delete" aria-label={`Izbriši ${recipe.title}`}
                  onClick={(event) => {
                    triggerRef.current = event.currentTarget;
                    setError(null);
                    setSuccess(null);
                    setSelectedRecipe(recipe);
                  }}>
                  Izbriši
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <dialog ref={dialogRef} className="delete-dialog" aria-labelledby="delete-recipe-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            closeDialog();
          }
        }}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}>
        <h2 id="delete-recipe-title">Izbriši recept?</h2>
        <p>Recept »{selectedRecipe?.title}« bo trajno izbrisan. Tega dejanja ni mogoče razveljaviti.</p>
        <div className="delete-dialog-actions">
          <button type="button" className="button button-secondary" ref={cancelRef}
            onClick={() => closeDialog()} disabled={deleting}>Prekliči</button>
          <button type="button" className="button" onClick={confirmDelete} disabled={deleting}>
            {deleting ? 'Brisanje …' : 'Izbriši'}
          </button>
        </div>
      </dialog>
    </section>
  );
}
