export const foods = [
  {
    id: 1,
    name: "Classic Burger",
    category: "Burger",
    price: 199,
    rating: 4.8,
    image:
      "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=80",
  },
  {
    id: 2,
    name: "Margherita Pizza",
    category: "Pizza",
    price: 249,
    rating: 4.7,
    image:
      "https://images.unsplash.com/photo-1579751626657-72bc17010498?auto=format&fit=crop&w=500&q=80",
  },
  {
    id: 3,
    name: "Chicken Fried Rice",
    category: "Rice",
    price: 180,
    rating: 4.6,
    image:
      "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=500&q=80",
  },
  {
    id: 4,
    name: "French Fries",
    category: "Snacks",
    price: 99,
    rating: 4.5,
    image:
      "https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=500&q=80",
  },

{
  id: 5,
  name: "Double Cheese Burger",
  category: "Burger",
  price: 299,
  rating: 4.9,
  image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80"
},
{
  id: 6,
  name: "Chicken Burger",
  category: "Burger",
  price: 249,
  rating: 4.8,
  image: "https://images.unsplash.com/photo-1606755962773-d324e0a13086?auto=format&fit=crop&w=800&q=80"
},
{
  id: 7,
  name: "Pepperoni Pizza",
  category: "Pizza",
  price: 299,
  rating: 4.9,
  image: "https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=800&q=80"
},
{
  id: 8,
  name: "Veg Pizza",
  category: "Pizza",
  price: 229,
  rating: 4.6,
  image: "https://images.unsplash.com/photo-1571407970349-bc81e7e96d47?auto=format&fit=crop&w=800&q=80"
},
{
  id: 9,
  name: "Chicken Biryani",
  category: "Rice",
  price: 280,
  rating: 4.9,
  image: "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=800&q=80"
},
{
  id: 10,
  name: "Veg Fried Rice",
  category: "Rice",
  price: 160,
  rating: 4.5,
  image: "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=800&q=80"
},
{
  id: 11,
  name: "Chicken Nuggets",
  category: "Snacks",
  price: 149,
  rating: 4.7,
  image: "https://images.unsplash.com/photo-1562967916-eb82221dfb92?auto=format&fit=crop&w=800&q=80"
},
{
  id: 12,
  name: "Onion Rings",
  category: "Snacks",
  price: 129,
  rating: 4.6,
  image: "https://images.unsplash.com/photo-1639024471283-03518883512d?auto=format&fit=crop&w=800&q=80"
},
{
  id: 13,
  name: "Chicken Shawarma",
  category: "Snacks",
  price: 199,
  rating: 4.8,
  image: "https://images.unsplash.com/photo-1529006557810-274b9b2fc783?auto=format&fit=crop&w=800&q=80"
},
{
  id: 14,
  name: "Chocolate Milkshake",
  category: "Snacks",
  price: 120,
  rating: 4.7,
  image: "https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=800&q=80"
}

];

export const categories = ["All", ...new Set(foods.map((f) => f.category))];