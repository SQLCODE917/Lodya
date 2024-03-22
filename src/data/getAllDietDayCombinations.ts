import { DietDay, Meal } from '../types';

export const dietDay:DietDay = {
  totalRecipes: 9,
  meals: {
    BREAKFAST: {
      totalRecipes: 2,
      recipeIds: [],
    },
    LUNCH: {
      totalRecipes: 2,
      recipeIds: [],
    },
    DINNER: {
      totalRecipes: 2,
      recipeIds: [],
    },
    SNACK: {
      totalRecipes: 2,
      recipeIds: [],
    },
    DRINK: {
      totalRecipes: 1,
      recipeIds: [],
    },
  },
};

export const recipeIdsByMeal:Record<Meal, Array<string>> = {
  BREAKFAST: ['b1', 'b2', 'b3'],
  LUNCH: ['l1', 'l2', 'l3'],
  DINNER: ['d1', 'd2', 'd3'],
  SNACK: ['s1', 's2', 's3'],
  DRINK: ['dr1', 'dr2']
};

export const allDietDayCombinationsExpected:Array<DietDay> = [
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b2"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b1",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l2"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l1",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d2"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d1",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s2"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s1",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr1"
        ]
      }
    }
  },
  {
    "totalRecipes": 9,
    "meals": {
      "BREAKFAST": {
        "totalRecipes": 2,
        "recipeIds": [
          "b2",
          "b3"
        ]
      },
      "LUNCH": {
        "totalRecipes": 2,
        "recipeIds": [
          "l2",
          "l3"
        ]
      },
      "DINNER": {
        "totalRecipes": 2,
        "recipeIds": [
          "d2",
          "d3"
        ]
      },
      "SNACK": {
        "totalRecipes": 2,
        "recipeIds": [
          "s2",
          "s3"
        ]
      },
      "DRINK": {
        "totalRecipes": 1,
        "recipeIds": [
          "dr2"
        ]
      }
    }
  }
]
