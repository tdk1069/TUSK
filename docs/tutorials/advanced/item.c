#include <std.h>
#include <msg.h>
#include <comdesc.h>
#include <defs.h>

inherit OBJECT;


int cork = 1;
string show_bottle(string str);

void create()
{
   ::create();
   set_name("Green Bottle");
   set_id(({"green bottle","bottle","glass bottle"}));
   set_short("Green Bottle");
   set_long(COMBINE(({(:show_bottle:),
            DAYCHANGE("The bottle shines with an unearthly glow in "
                         "the darkness of the night. ",
                      "The morning sun glints off the curves of the "
                         "bottle. ",
                      "The midday sun illuminates the bottle, turning "
                         "it into a shining lantern! ",
                      "Dusk falls and adds a dull sheen to the green "
                         "glass of the bottle. "),
            ALIGNCHANGE("Full of wine, this bottle would be best given "
                           "to friends. ",
                        "Full of wine, you decide that this bottle "
                           "taste good, shared with friends. ",
                        "Full of wine, you decide to swig this bottle "
                           "by yourself, would be the best option. ")})));
   set_weight(15);
   set_value(0);   
   add_item("cork","A cork stopper, stuck in the neck of the "
                   "bottle, keeping the wine in.");
}

void init()
{
     add_action("open_bottle","open");
}

int open_bottle(string str)
{
    if(!str)
         {
         return notify_fail("Open what?\n");        
         }
    if(str!= "bottle" && str!= "wine bottle")
         {
         return notify_fail("You can't open that!\n");
         }
       
    if(!cork) 
         {
         return notify_fail("The bottle is already open!\n"); 
         }
    message("my_action","You clamp your teeth onto the cork of the "
            "wine bottle and give it a mighty yank! The cork flies "
            "out with an audible *POP*!",TP);
    message("other_action",this_player()->query_cap_name()+" yanks "
            "the cork out of a wine bottle!",TO,TP);
    remove_item("cork");
    cork=0;                                                             
    return 1;
}

string show_bottle(string str)
   {
   if(cork)
   return "A green coloured glass bottle full of red wine. A cork " 
            "lies firmly embedded in the neck. You may be able to " 
            "open it. ";
   else
   return "A green coloured glass bottle full of red wine. Traces " 
            "of cork lie floating on the surface - the only " 
            "remainders of the cork that kept it closed. ";
}


