-- Linter de Supabase (0011): la función del trigger debe fijar su search_path.
ALTER FUNCTION audit.forbid_mutation() SET search_path = '';
