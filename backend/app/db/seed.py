"""Idempotent database seeding for Campus Byte demo accounts, restaurants, menus, and orders."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.models import (
    AdminReminderLog,
    MenuItem,
    Order,
    OrderItem,
    PaymentLedger,
    Restaurant,
    Review,
    User,
)


def seed_database(db: Session) -> None:
    """
    Populate realistic Campus Byte demo data idempotently:
    - 3 Demo roles: customer@campus.demo, owner@campus.demo, delivery@campus.demo (password123)
    - 3 Campus Restaurants: Dosa Point, Pizza Point, Non Veg Point with tailored INR menus
    - Historical delivered orders + active placed/assigned orders
    """
    customer = db.query(User).filter(User.email == "customer@campus.demo").first()
    if not customer:
        customer = User(
            full_name="Aarav Sharma",
            email="customer@campus.demo",
            hashed_password=hash_password("password123"),
            role="customer",
        )
        db.add(customer)
        db.flush()

    owner = db.query(User).filter(User.email == "owner@campus.demo").first()
    if not owner:
        owner = User(
            full_name="Priya Nair",
            email="owner@campus.demo",
            hashed_password=hash_password("password123"),
            role="owner",
        )
        db.add(owner)
        db.flush()

    delivery_partner = db.query(User).filter(User.email == "delivery@campus.demo").first()
    if not delivery_partner:
        delivery_partner = User(
            full_name="Rohan Verma",
            email="delivery@campus.demo",
            hashed_password=hash_password("password123"),
            role="delivery",
        )
        db.add(delivery_partner)
        db.flush()

    restaurants_spec = [
        {
            "name": "Dosa Point",
            "description": "Crisp golden South Indian dosas, fluffy podi idlis, uttapams, and hot brass-tumbler filter coffee made fresh on the griddle.",
            "address": "Library Courtyard, Block C, Campus Central",
            "contact_number": "+91-98765-43210",
            "image_url": "/src/assets/images/rest_dosa_house_1797071104676.jpg",
            "is_open": True,
            "menu": [
                ("Mysore Masala Dosa", "Crisp fermented crepe brushed with fiery red garlic chutney, spiced potato bhaji, coconut chutney, and sambar.", Decimal("135.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("Ghee Roast Paper Dosa", "Extra-long thin crispy dosa roasted in aromatic clarified butter and served with triple chutneys.", Decimal("150.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("Ghee Podi Idli (3 pcs)", "Soft steamed rice cakes tossed in roasted lentil gunpowder spice and warm cow ghee.", Decimal("110.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("Onion Tomato Uttapam", "Thick savoury rice-lentil pancake topped with caramelized onions, green chillies, and fresh coriander.", Decimal("125.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("South Indian Filter Coffee", "Freshly brewed Kumbakonam chicory decoction frothed with hot farm milk.", Decimal("55.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Rava Onion Masala Dosa", "Lacy golden semolina crepe studded with peppercorns, roasted onions, cumin, and potato masala.", Decimal("145.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("Cheese Schezwan Masala Dosa", "Campus favourite crispy dosa stuffed with tangy Schezwan potato filling and melted cheddar cheese.", Decimal("165.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("Medu Vada Sambar (2 pcs)", "Crunchy golden urad-dal doughnuts served piping hot with drumstick sambar and coconut chutney.", Decimal("85.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("Mini Tiffin Combo", "Two soft idlis, one crisp medu vada, and a mini ghee masala dosa with sambar and two chutneys.", Decimal("175.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
                ("Paneer Bhurji Dosa", "Golden crisp dosa generously filled with spiced crumbled cottage cheese, tomatoes, and curry leaves.", Decimal("170.00"), "/src/assets/images/rest_dosa_house_1797071104676.jpg", True),
            ],
        },
        {
            "name": "Pizza Point",
            "description": "Hand-stretched stone-baked campus pizzas loaded with melted mozzarella, tandoori paneer toppings, and warm garlic breadsticks.",
            "address": "Student Union Plaza, Gate 2, Campus East",
            "contact_number": "+91-98765-43211",
            "image_url": "/src/assets/images/rest_pizza_point_1797076185104.jpg",
            "is_open": True,
            "menu": [
                ("Farmhouse Cheese Burst Pizza", "Stone-baked 10-inch crust with molten cheese core, roasted bell peppers, sweet corn, olives, and fresh basil.", Decimal("260.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Tandoori Paneer Makhani Pizza", "Smoky marinated paneer tikka, red paprika, red onions, and rich makhani tomato sauce topped with mozzarella.", Decimal("280.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Classic Margherita Pizza", "San Marzano style tomato sauce, stretched mozzarella, cracked black pepper, and fresh sweet basil leaves.", Decimal("195.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Cheesy Garlic Breadsticks (4 pcs)", "Oven-toasted herb butter breadsticks stuffed with gooey mozzarella and served with jalapeno dip.", Decimal("120.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Peri-Peri Loaded Fries", "Crisp skin-on fries dusted with tangy peri-peri spice and drizzled with warm cheddar cheese sauce.", Decimal("95.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Peppy Paneer & Jalapeno Pizza", "Spiced soft paneer cubes, crisp capsicum, zesty pickled jalapenos, and bubbling mozzarella on hand-tossed dough.", Decimal("275.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Mexican Veg Supreme Pizza", "Charred sweet corn, black olives, jalapenos, onions, and smoky chipotle drizzle over melted mozzarella.", Decimal("255.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Double Cheese Corn Pizza", "Extra-generous mozzarella and cheddar blend topped with juicy golden sweet corn and Italian oregano.", Decimal("225.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("White Sauce Penne Alfredo Pasta", "Al dente penne tossed in creamy roasted-garlic parmesan sauce with broccoli, olives, and garlic toast.", Decimal("190.00"), "/src/assets/images/rest_pizza_point_1797076185104.jpg", True),
                ("Choco Lava Cake & Cold Coffee", "Warm molten dark-chocolate cake paired with a chilled cafe-style blended iced coffee.", Decimal("145.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
            ],
        },
        {
            "name": "Non Veg Point",
            "description": "Char-grilled tandoori chicken tikka, slow-cooked Hyderabadi dum biryani, butter chicken bowls, and spiced seekh rolls.",
            "address": "Hostel Lane 4, Near Sports Complex",
            "contact_number": "+91-98765-43212",
            "image_url": "/src/assets/images/rest_non_veg_point_1797076184652.jpg",
            "is_open": True,
            "menu": [
                ("Hyderabadi Chicken Dum Biryani", "Long-grain saffron basmati rice slow-cooked on dum with spiced chicken, fried onions, boiled egg, and cucumber raita.", Decimal("245.00"), "/src/assets/images/dish_hyderabadi_biryani_1797071104751.jpg", True),
                ("Butter Chicken Masala Bowl", "Char-grilled boneless chicken simmered in velvety tomato-butter gravy served with two garlic naans.", Decimal("265.00"), "/src/assets/images/rest_non_veg_point_1797076184652.jpg", True),
                ("Smoky Tandoori Chicken Tikka (6 pcs)", "Yogurt-and-Kashmiri-chilli marinated chicken thighs skewered over charcoal with mint chutney and pickled onions.", Decimal("220.00"), "/src/assets/images/rest_non_veg_point_1797076184652.jpg", True),
                ("Chicken Seekh Kebab Roll", "Juicy spiced minced chicken seekh kebab wrapped in a flaky laccha paratha with mint mayo.", Decimal("160.00"), "/src/assets/images/rest_non_veg_point_1797076184652.jpg", True),
                ("Mutton Rogan Josh", "Slow-braised tender Kashmiri-style mutton curry infused with whole spices and saffron.", Decimal("340.00"), "/src/assets/images/rest_non_veg_point_1797076184652.jpg", True),
                ("Crispy Chicken 65 Starter", "South-style spicy fried boneless chicken tossed with crackling curry leaves, garlic, and green chillies.", Decimal("195.00"), "/src/assets/images/rest_non_veg_point_1797076184652.jpg", True),
                ("Egg Bhurji & 2 Butter Paratha Meal", "Three-egg spiced street-style scramble cooked with onions and green chillies, served with two flaky parathas.", Decimal("135.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Afghani Malai Chicken Tikka (6 pcs)", "Creamy cashew-and-cardamom marinated chicken morsels roasted tender in the clay tandoor.", Decimal("240.00"), "/src/assets/images/rest_non_veg_point_1797076184652.jpg", True),
                ("Double Chicken Kathi Roll", "Double portion of smoky tandoori chicken tikka rolled in an egg-washed paratha with tangy chutney.", Decimal("180.00"), "/src/assets/images/rest_non_veg_point_1797076184652.jpg", True),
                ("Chicken Kadhai with 2 Butter Naan", "Wok-tossed chicken chunks cooked with crushed coriander seeds, bell peppers, and spiced onion-tomato gravy.", Decimal("275.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
            ],
        },
        {
            "name": "Burger Point",
            "description": "Toasted brioche smash burgers, crispy paneer and chicken fillets, cheesy wraps, and golden peri-peri fries.",
            "address": "Engineering Quad, Food Court Stall 2",
            "contact_number": "+91-98765-43213",
            "image_url": "/src/assets/images/rest_burger_point_1797077404239.jpg",
            "is_open": True,
            "menu": [
                ("Crispy Paneer Makhani Burger", "Crunchy herb-crusted paneer patty, cheddar slice, pickled onions, and smoky makhani mayo in a toasted brioche bun.", Decimal("155.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
                ("Double Chicken Smash Burger", "Two seared spiced chicken patties layered with melted American cheddar, crisp lettuce, and house burger sauce.", Decimal("195.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
                ("Classic Aloo Tikki Cheese Burger", "Golden spiced potato-pea patty topped with melted cheese, tomato, and tangy mint mayo.", Decimal("95.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
                ("Peri-Peri Crispy Chicken Burger", "Buttermilk-fried chicken fillet glazed with spicy peri-peri mayo and crunchy slaw.", Decimal("185.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
                ("Loaded Cheese & Jalapeno Fries", "Crisp seasoned fries smothered in warm cheddar sauce, jalapenos, and chipotle drizzle.", Decimal("115.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
                ("Smoky Chipotle Paneer Wrap", "Grilled cottage cheese strips, crisp peppers, and chipotle mayo wrapped in a warm tortilla.", Decimal("145.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
                ("Crispy Veg Nuggets (8 pcs)", "Bite-sized golden corn and cheese nuggets served with smoky BBQ and garlic mayo dips.", Decimal("110.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
                ("Student Burger & Fries Combo", "Any classic veg burger paired with regular peri-peri fries and a chilled mint lemonade.", Decimal("175.00"), "/src/assets/images/rest_burger_point_1797077404239.jpg", True),
            ],
        },
        {
            "name": "Chai & Snacks Point",
            "description": "Steaming kulhad adrak chai, buttery bun maska, crispy samosa chaat, masala Maggi bowls, and toasted campus sandwiches.",
            "address": "Main Gate Lawn, Clock Tower Plaza",
            "contact_number": "+91-98765-43214",
            "image_url": "/src/assets/images/rest_chai_chaska_1797071105953.jpg",
            "is_open": True,
            "menu": [
                ("Adrak Elaichi Kulhad Chai", "Slow-simmered Assam tea brewed with crushed ginger and green cardamom in a traditional clay kulhad.", Decimal("35.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Irani Bun Maska & Chai Combo", "Soft toasted sweet bun slathered with whipped salted butter alongside a hot kulhad of masala chai.", Decimal("75.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Punjabi Samosa Chaat (2 pcs)", "Flaky spiced potato samosas topped with spiced chickpeas, chilled yogurt, tamarind-mint chutneys, and sev.", Decimal("85.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Double Butter Cheese Maggi", "Steaming campus-classic masala noodles tossed with green peas, butter, and melted cheddar cheese.", Decimal("90.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Bombay Veg Grilled Sandwich", "Triple-decker toasted sandwich layered with spicy mint chutney, spiced potato, cucumber, tomato, and cheese.", Decimal("105.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Kanda Poha with Sev", "Light flattened rice tempered with mustard seeds, curry leaves, roasted peanuts, and fresh lemon.", Decimal("65.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Crispy Bread Pakora (2 pcs)", "Golden gram-flour fried bread stuffed with spiced mashed potato and paneer, served with green chutney.", Decimal("70.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
                ("Iced Lemon Mint Cooler", "Refreshing freshly muddled mint leaves, lime juice, black salt, and chilled sparkling soda.", Decimal("55.00"), "/src/assets/images/rest_chai_chaska_1797071105953.jpg", True),
            ],
        },
        {
            "name": "Noodle & Momos Point",
            "description": "Wok-tossed Indo-Chinese hakka noodles, bamboo-steamed & kurkure momos, chilli paneer, and spicy Schezwan bowls.",
            "address": "Auditorium Walkway, South Campus",
            "contact_number": "+91-98765-43215",
            "image_url": "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg",
            "is_open": True,
            "menu": [
                ("Steamed Veg Darjeeling Momos (8 pcs)", "Delicate hand-pleated dumplings stuffed with seasoned cabbage, carrot, and ginger served with fiery red chutney.", Decimal("110.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
                ("Tandoori Paneer Momos (8 pcs)", "Smoky clay-oven roasted paneer dumplings glazed with spiced yogurt marinade and served with mint mayo.", Decimal("155.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
                ("Street-Style Veg Hakka Noodles", "High-flame wok-tossed noodles with crunchy bell peppers, spring onions, soy glaze, and roasted garlic.", Decimal("140.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
                ("Chilli Garlic Schezwan Noodles", "Fiery red Schezwan peppercorn wok noodles tossed with crisp vegetables and toasted sesame.", Decimal("155.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
                ("Crispy Honey Chilli Potato", "Double-fried potato fingers glazed in sweet-and-spicy chilli honey sauce with spring onions and sesame.", Decimal("145.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
                ("Veg Manchurian & Fried Rice Bowl", "Crisp vegetable dumplings simmered in savoury soy-garlic gravy served over aromatic wok-fried rice.", Decimal("185.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
                ("Kurkure Crunchy Chicken Momos (8 pcs)", "Extra-crispy crumb-coated chicken momos fried golden and paired with spicy Schezwan dip.", Decimal("165.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
                ("Chilli Paneer Dry Starter", "Golden cottage cheese cubes wok-tossed with diced capsicum, onions, green chillies, and soy-garlic sauce.", Decimal("195.00"), "/src/assets/images/rest_noodle_momos_point_1797077404245.jpg", True),
            ],
        },
        {
            "name": "Thali & Paratha Point",
            "description": "Homestyle North Indian deluxe thalis, tandoor-stuffed parathas with white butter, dal makhani, and rajma chawal bowls.",
            "address": "Hostel Mess Avenue, Block A",
            "contact_number": "+91-98765-43216",
            "image_url": "/src/assets/images/rest_spice_route_1797071103722.jpg",
            "is_open": True,
            "menu": [
                ("Deluxe Campus Veg Thali", "Paneer butter masala, dal makhani, seasonal sabzi, jeera rice, 3 butter rotis, raita, salad, and gulab jamun.", Decimal("210.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Tandoori Aloo Pyaaz Paratha (2 pcs)", "Whole-wheat parathas generously stuffed with spiced potato and onion, served with white butter, curd, and pickle.", Decimal("120.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Stuffed Paneer Kulcha Combo", "Two crisp tandoor-baked Amritsari paneer kulchas served with tangy pindi chole and mint chutney.", Decimal("165.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Punjabi Rajma Chawal Bowl", "Slow-cooked red kidney bean curry simmered with ginger and garam masala over steamed basmati rice.", Decimal("130.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Dal Makhani & 2 Garlic Naan", "Overnight-simmered black lentils finished with cream and butter alongside two crisp tandoori garlic naans.", Decimal("185.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Chole Bhature Plate (2 pcs)", "Fluffy golden bhature paired with rich Amritsari spiced chickpeas, pickled onions, and green chilli.", Decimal("140.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Kadhai Paneer Mini Meal", "Cottage cheese simmered with roasted coriander and bell peppers served with 3 tawa phulkas and salad.", Decimal("175.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
                ("Punjabi Sweet Malai Lassi", "Chilled hand-churned thick yogurt lassi topped with fresh malai and crushed pistachios.", Decimal("75.00"), "/src/assets/images/rest_spice_route_1797071103722.jpg", True),
            ],
        },
        {
            "name": "Dessert & Shake Point",
            "description": "Crisp Belgian chocolate waffles, warm walnut brownie sundaes, thick cafe cold coffee, and seasonal fruit shakes.",
            "address": "Student Recreation Centre, Terrace Cafe",
            "contact_number": "+91-98765-43217",
            "image_url": "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg",
            "is_open": True,
            "menu": [
                ("Belgian Triple Chocolate Waffle", "Crisp warm Belgian waffle drizzled with dark, milk, and white chocolate ganache plus a scoop of vanilla gelato.", Decimal("165.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
                ("Classic Cafe Cold Coffee", "Rich espresso blended smooth with chilled milk, vanilla ice cream, and cocoa dusting.", Decimal("115.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
                ("Hot Fudge Walnut Brownie Sundae", "Warm gooey chocolate walnut brownie topped with two vanilla scoops, hot chocolate fudge, and roasted almonds.", Decimal("155.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
                ("Oreo Crumble Thick Shake", "Velvety thick chocolate-cookie milkshake blended with crushed Oreo biscuits and whipped cream.", Decimal("135.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
                ("Alphonso Mango Thick Shake", "Creamy chilled shake made with ripe Alphonso mango pulp and velvety ice cream.", Decimal("130.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
                ("KitKat Hazelnut Shake", "Roasted hazelnut chocolate shake blended with crispy wafer chocolate bars.", Decimal("145.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
                ("Warm Gulab Jamun with Ice Cream", "Two soft cardamom-syrup gulab jamuns paired with chilled Madagascar vanilla ice cream.", Decimal("95.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
                ("Biscoff Caramel Waffle", "Golden crisp waffle coated with spiced caramelized Biscoff spread and crunchy biscuit crumble.", Decimal("175.00"), "/src/assets/images/rest_dessert_shake_point_1797077405548.jpg", True),
            ],
        },
    ]

    seeded_restaurants = []
    for spec in restaurants_spec:
        restaurant = db.query(Restaurant).filter(Restaurant.name == spec["name"]).first()
        if not restaurant:
            restaurant = Restaurant(
                owner_id=owner.id,
                name=spec["name"],
                description=spec["description"],
                address=spec["address"],
                contact_number=spec["contact_number"],
                image_url=spec["image_url"],
                is_open=spec["is_open"],
            )
            db.add(restaurant)
            db.flush()

            for item_name, desc, price, img, avail in spec["menu"]:
                db.add(
                    MenuItem(
                        restaurant_id=restaurant.id,
                        name=item_name,
                        description=desc,
                        price=price,
                        image_url=img,
                        is_available=avail,
                    )
                )
            db.flush()
        seeded_restaurants.append(restaurant)

    if owner.restaurant_id is None and seeded_restaurants:
        owner.restaurant_id = seeded_restaurants[0].id
        db.flush()

    if db.query(Order).count() == 0 and len(seeded_restaurants) >= 3:
        dosa_point, pizza_point, non_veg_point = seeded_restaurants[0], seeded_restaurants[1], seeded_restaurants[2]
        dosa_items = db.query(MenuItem).filter(MenuItem.restaurant_id == dosa_point.id).all()
        pizza_items = db.query(MenuItem).filter(MenuItem.restaurant_id == pizza_point.id).all()
        nv_items = db.query(MenuItem).filter(MenuItem.restaurant_id == non_veg_point.id).all()

        now = datetime.now(timezone.utc)

        # Delivered order from Non Veg Point
        biryani, seekh = nv_items[0], nv_items[3]
        order1 = Order(
            customer_id=customer.id,
            restaurant_id=non_veg_point.id,
            delivery_partner_id=delivery_partner.id,
            delivery_address="Hostel Block B, Room 214",
            status="delivered",
            subtotal=biryani.price + seekh.price,
            payment_status="paid",
            return_status="none",
            created_at=now - timedelta(days=3),
            updated_at=now - timedelta(days=3),
        )
        db.add(order1)
        db.flush()
        db.add_all([
            OrderItem(order_id=order1.id, menu_item_id=biryani.id, item_name=biryani.name, quantity=1, unit_price=biryani.price, line_total=biryani.price),
            OrderItem(order_id=order1.id, menu_item_id=seekh.id, item_name=seekh.name, quantity=1, unit_price=seekh.price, line_total=seekh.price),
            PaymentLedger(order_id=order1.id, transaction_type="payment", amount=order1.subtotal, transaction_status="success", transaction_reference=f"PAY-SEED-{order1.id}"),
            Review(order_id=order1.id, customer_id=customer.id, restaurant_id=non_veg_point.id, rating=5, comment="Steaming hot dum biryani and juicy seekh roll delivered quickly."),
        ])

        # Delivered order from Dosa Point
        dosa, coffee = dosa_items[0], dosa_items[4]
        order2 = Order(
            customer_id=customer.id,
            restaurant_id=dosa_point.id,
            delivery_partner_id=delivery_partner.id,
            delivery_address="CS Department Lab 3, 2nd Floor",
            status="delivered",
            subtotal=(dosa.price * 2) + coffee.price,
            payment_status="paid",
            return_status="none",
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(days=1),
        )
        db.add(order2)
        db.flush()
        db.add_all([
            OrderItem(order_id=order2.id, menu_item_id=dosa.id, item_name=dosa.name, quantity=2, unit_price=dosa.price, line_total=dosa.price * 2),
            OrderItem(order_id=order2.id, menu_item_id=coffee.id, item_name=coffee.name, quantity=1, unit_price=coffee.price, line_total=coffee.price),
            PaymentLedger(order_id=order2.id, transaction_type="payment", amount=order2.subtotal, transaction_status="success", transaction_reference=f"PAY-SEED-{order2.id}"),
        ])

        # Active placed order from Pizza Point
        paneer_pizza = pizza_items[1]
        order3 = Order(
            customer_id=customer.id,
            restaurant_id=pizza_point.id,
            delivery_partner_id=None,
            delivery_address="Hostel Block B, Room 214",
            status="placed",
            subtotal=paneer_pizza.price,
            payment_status="paid",
            return_status="none",
            created_at=now - timedelta(minutes=10),
            updated_at=now - timedelta(minutes=10),
        )
        db.add(order3)
        db.flush()
        db.add_all([
            OrderItem(order_id=order3.id, menu_item_id=paneer_pizza.id, item_name=paneer_pizza.name, quantity=1, unit_price=paneer_pizza.price, line_total=paneer_pizza.price),
            PaymentLedger(order_id=order3.id, transaction_type="payment", amount=order3.subtotal, transaction_status="success", transaction_reference=f"PAY-SEED-{order3.id}"),
            AdminReminderLog(
                restaurant_id=pizza_point.id,
                order_id=order3.id,
                reminder_type="pending_order",
                message=f"Order #{order3.id} from Pizza Point is awaiting kitchen acceptance.",
                status="open",
            ),
        ])

    db.commit()
