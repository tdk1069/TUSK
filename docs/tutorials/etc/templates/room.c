//      A standard workroom for a new wizard
//      From the Elephant Mudlib - Coded by Larnen 30/3/95
//      Stuff added Ajeroth (14/01/98) & updated by Cordelia (26/08/00)

#include "../include/include.h"

#include <std.h>

inherit ROOM;

void create()
{
    ::create();
    set_short("A Wizards Workroom");
    set_long("This is the workroom of a new Wizard. Whoever "
             "lives here has been buried under a pile of laws "
             "and rules to read. A small window is set in the "
             "west wall, and there is a desk pushed up against "
             "the south wall.");
    set_light(3);

    set_exits((["square": "/d/town/market/rooms/msquare2",
                "door"  : "/d/wizards/wizhalls/rooms/adv_inner"]));

    set_items((["workroom":"Nice, isnt it? And its yours to play "
                "around with!",
                "window":"It has a nice view of the surrounding "
                "countryside.",
                "desk":"It is piled high with laws and rules!",
                ({"laws","rules"}):"Wow! Do you need to know ALL "
                "that to be a Wizard??"]));

    set_search("desk","You rifle through the piles of laws and "
               "rules on the desk, but fail to find anything "
               "interesting.");
    set_search("","You hunt around the room, but there "
               "is nothing interesting hidden away.");

    set_smell("default","The room smells very fresh.");
    set_smell("window","You get a whiff of green meadows from "
              "out of the window.");

    set_listen("default","All is quiet in here.");

    add_object(MONDIR+"guard","A tall looking Dwarf marches in and "
                      "salutes you.",RT_TRACK);
    add_pre_exit_function("square","no_pets");
}

// Prevent monsters accidently roaming/wimpying into the square!
int no_pets()
{
    if(!TP->is_player()) return 0;
    return 1;
}
