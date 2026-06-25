import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";

import { createHbProjectAndNavigateWithToast } from "../../../lib";

export const useCreateHbProject = () => {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);

  const createProject = useCallback(async () => {
    if (isCreating) {
      return;
    }
    setIsCreating(true);
    try {
      await createHbProjectAndNavigateWithToast(navigate);
    } finally {
      setIsCreating(false);
    }
  }, [isCreating, navigate]);

  return { createProject, isCreating };
};
