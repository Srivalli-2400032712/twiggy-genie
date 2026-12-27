
function filterSafeDishes(dishes, user) {
  return dishes.filter((dish) => {
    // Check dietary preference
    if (user.diet === "veg" && dish.veg_type !== "veg") {
      return false;
    }

    if (user.diet === "jain" &&
        (dish.veg_type !== "veg" || !dish.jain_friendly)) {
      return false;
    }

    if (user.diet === "eggetarian" &&
        !["veg", "egg"].includes(dish.veg_type)) {
      return false;
    }

    // Check declared allergens
    const dishAllergens = (dish.allergens || []).map(a =>
      a.toLowerCase()
    );

    const userAllergens = (user.allergens || []).map(a =>
      a.toLowerCase()
    );

    const normalize = (value) =>
  value.toLowerCase().trim().replace(/s$/, "");

if (
  userAllergens.some(userAllergen =>
    dishAllergens.some(dishAllergen =>
      normalize(userAllergen) === normalize(dishAllergen)
    )
  )
) {
  return false;
}

    // Check budget
    if (dish.price > user.budget) {
      return false;
    }

    return true;
  });
}

module.exports = { filterSafeDishes };
