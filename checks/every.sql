with last_sales as (
    select
        customer,
        item
    from sales
    qualify row_number() over (partition by customer order by sold desc) = 1
),

wanted as (
    select
        orders.slip,
        orders.customer,
        orders.qty,
        coalesce(orders.item, last_sales.item) as item
    from orders
    left join last_sales on orders.customer = last_sales.customer
),

things as (
    select distinct
        tag,
        item,
        arrived
    from stock
    where item in (select wanted.item from wanted)
),

numbered as (
    select
        tag,
        item,
        row_number() over (partition by item order by arrived) as place
    from things
),

places as (
    select
        customer,
        item,
        qty,
        sum(qty) over (partition by item order by slip) as last_place
    from wanted
)

select
    numbered.tag,
    places.customer
from numbered
inner join places
    on
        numbered.item = places.item
        and numbered.place > places.last_place - places.qty
        and numbered.place <= places.last_place
