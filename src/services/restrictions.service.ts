import { DietDay, Meal, MealEnum, NonRepeatableBetweenDays, Recipe } from '../types';
import { entries } from './core/utils';
import { recipesByIds } from '../repositories/recipes.repository';

type RemoveRepetitionBetweenDaysRecipesProps = {
  lastDietDay: DietDay,
  recipeIdsByMeal: Record<Meal, Array<string>>
};

async function removeRepetitionBetweenDaysRecipes({ lastDietDay, recipeIdsByMeal }: RemoveRepetitionBetweenDaysRecipesProps):Promise<Record<Meal, Array<string>>> {
  const validRecipeIdsByMeal:Record<Meal, Array<string>> = {
    [MealEnum.BREAKFAST]: new Array<string>(),
    [MealEnum.LUNCH]: new Array<string>(),
    [MealEnum.DINNER]: new Array<string>(),
    [MealEnum.SNACK]: new Array<string>(),
    [MealEnum.DRINK]: new Array<string>(),
  };

  for (const [, meal] of entries(MealEnum)) {
    const { recipeIds } = lastDietDay.meals[meal];
    const lastDietDayRecipes: Array<Recipe> = await recipesByIds(recipeIds);
    const lastDayNonRepeatables: Array<NonRepeatableBetweenDays> = lastDietDayRecipes.reduce((accumulator, lastDietDayRecipe) => {
      const { nonRepeatableBetweenDays } = lastDietDayRecipe;
      accumulator = accumulator.concat(nonRepeatableBetweenDays.filter((nonRepeatable) => accumulator.indexOf(nonRepeatable) < 0));
      return accumulator;
    }, new Array<NonRepeatableBetweenDays>());

    const potentialRecipeIds = recipeIdsByMeal[meal];
    const potentialRecipes: Array<Recipe> = await recipesByIds(potentialRecipeIds);
    const validRecipes = potentialRecipes.filter((potentialRecipe) => 
      potentialRecipe
        .nonRepeatableBetweenDays
        .filter((potentialNonRepeatable) => lastDayNonRepeatables.indexOf(potentialNonRepeatable) < 0).length > 0);

    const validRecipeIds = validRecipes.map(({id}) => id);
    validRecipeIdsByMeal[meal] = validRecipeIds; 
  }

  return validRecipeIdsByMeal;
}

export {
  removeRepetitionBetweenDaysRecipes
};
